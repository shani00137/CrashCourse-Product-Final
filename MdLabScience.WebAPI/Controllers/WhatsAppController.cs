using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using MdLabScience.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace MdLabScience.Controllers
{
    // Meta WhatsApp Cloud API webhook. GET is used once by Meta to verify the
    // callback URL; POST receives inbound messages and replies through the bot.
    [ApiController]
    [Route("api/[controller]")]
    [AllowAnonymous]
    public class WhatsAppController : ControllerBase
    {
        private readonly WhatsAppService _whatsApp;
        private readonly WhatsAppBotService _bot;
        private readonly IConfiguration _configuration;
        private readonly ILogger<WhatsAppController> _logger;

        public WhatsAppController(
            WhatsAppService whatsApp,
            WhatsAppBotService bot,
            IConfiguration configuration,
            ILogger<WhatsAppController> logger)
        {
            _whatsApp = whatsApp;
            _bot = bot;
            _configuration = configuration;
            _logger = logger;
        }

        [HttpGet("webhook")]
        public IActionResult VerifyWebhook(
            [FromQuery(Name = "hub.mode")] string? mode,
            [FromQuery(Name = "hub.verify_token")] string? token,
            [FromQuery(Name = "hub.challenge")] string? challenge)
        {
            var expectedToken = _configuration["WhatsApp:VerifyToken"];
            if (string.Equals(mode, "subscribe", StringComparison.OrdinalIgnoreCase) &&
                !string.IsNullOrWhiteSpace(expectedToken) &&
                string.Equals(token, expectedToken, StringComparison.Ordinal))
            {
                return Content(challenge ?? string.Empty, "text/plain");
            }

            _logger.LogWarning("Rejected WhatsApp webhook verification attempt.");
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        [HttpPost("webhook")]
        public async Task<IActionResult> ReceiveWebhook(CancellationToken cancellationToken)
        {
            Request.EnableBuffering();
            string body;
            using (var reader = new StreamReader(Request.Body, Encoding.UTF8, detectEncodingFromByteOrderMarks: false, leaveOpen: true))
            {
                body = await reader.ReadToEndAsync(cancellationToken);
            }
            Request.Body.Position = 0;

            if (!IsValidSignature(body))
            {
                _logger.LogWarning("Rejected WhatsApp webhook with an invalid signature.");
                return Unauthorized();
            }

            try
            {
                using var document = JsonDocument.Parse(body);
                if (!document.RootElement.TryGetProperty("entry", out var entries))
                {
                    return Ok("EVENT_RECEIVED");
                }

                foreach (var entry in entries.EnumerateArray())
                {
                    if (!entry.TryGetProperty("changes", out var changes))
                    {
                        continue;
                    }

                    foreach (var change in changes.EnumerateArray())
                    {
                        if (!change.TryGetProperty("value", out var value) ||
                            !value.TryGetProperty("messages", out var messages))
                        {
                            continue;
                        }

                        foreach (var message in messages.EnumerateArray())
                        {
                            var from = GetString(message, "from");
                            if (string.IsNullOrWhiteSpace(from))
                            {
                                continue;
                            }

                            var incoming = ExtractText(message);
                            var reply = _bot.BuildReply(incoming);
                            await _whatsApp.SendTextAsync(from!, reply, cancellationToken);
                        }
                    }
                }
            }
            catch (JsonException ex)
            {
                _logger.LogWarning(ex, "Received a malformed WhatsApp webhook payload.");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error while processing WhatsApp webhook.");
            }

            return Ok("EVENT_RECEIVED");
        }

        private bool IsValidSignature(string body)
        {
            var appSecret = _configuration["WhatsApp:AppSecret"];
            if (string.IsNullOrWhiteSpace(appSecret) ||
                appSecret.Contains("REPLACE_ME", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }

            var signature = Request.Headers["X-Hub-Signature-256"].FirstOrDefault();
            if (string.IsNullOrWhiteSpace(signature) || !signature.StartsWith("sha256=", StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }

            var expected = signature["sha256=".Length..].ToLowerInvariant();
            using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(appSecret));
            var computed = Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(body))).ToLowerInvariant();

            return CryptographicOperations.FixedTimeEquals(
                Encoding.ASCII.GetBytes(computed),
                Encoding.ASCII.GetBytes(expected));
        }

        private static string ExtractText(JsonElement message)
        {
            var type = GetString(message, "type");

            if (string.Equals(type, "text", StringComparison.OrdinalIgnoreCase) &&
                message.TryGetProperty("text", out var text) &&
                text.TryGetProperty("body", out var textBody))
            {
                return textBody.GetString() ?? string.Empty;
            }

            if (string.Equals(type, "button", StringComparison.OrdinalIgnoreCase) &&
                message.TryGetProperty("button", out var button) &&
                button.TryGetProperty("text", out var buttonText))
            {
                return buttonText.GetString() ?? string.Empty;
            }

            if (string.Equals(type, "interactive", StringComparison.OrdinalIgnoreCase) &&
                message.TryGetProperty("interactive", out var interactive))
            {
                if (interactive.TryGetProperty("button_reply", out var buttonReply) &&
                    buttonReply.TryGetProperty("title", out var buttonTitle))
                {
                    return buttonTitle.GetString() ?? string.Empty;
                }

                if (interactive.TryGetProperty("list_reply", out var listReply) &&
                    listReply.TryGetProperty("title", out var listTitle))
                {
                    return listTitle.GetString() ?? string.Empty;
                }
            }

            return string.Empty;
        }

        private static string? GetString(JsonElement element, string propertyName) =>
            element.TryGetProperty(propertyName, out var value) ? value.GetString() : null;
    }
}
