using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace MdLabScience.Services
{
    // Sends messages through the Meta WhatsApp Cloud API.
    // All values are read from the "WhatsApp" configuration section.
    public class WhatsAppService
    {
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly ILogger<WhatsAppService> _logger;
        private readonly string _phoneNumberId;
        private readonly string _accessToken;
        private readonly string _apiVersion;

        public WhatsAppService(
            IHttpClientFactory httpClientFactory,
            IConfiguration configuration,
            ILogger<WhatsAppService> logger)
        {
            _httpClientFactory = httpClientFactory;
            _logger = logger;
            _phoneNumberId = configuration["WhatsApp:PhoneNumberId"] ?? "";
            _accessToken = configuration["WhatsApp:AccessToken"] ?? "";
            _apiVersion = configuration["WhatsApp:ApiVersion"] ?? "v20.0";
        }

        public bool IsConfigured =>
            !string.IsNullOrWhiteSpace(_phoneNumberId) &&
            !string.IsNullOrWhiteSpace(_accessToken) &&
            !_phoneNumberId.Contains("REPLACE_ME", StringComparison.OrdinalIgnoreCase) &&
            !_accessToken.Contains("REPLACE_ME", StringComparison.OrdinalIgnoreCase);

        public async Task<bool> SendTextAsync(string to, string body, CancellationToken cancellationToken = default)
        {
            if (!IsConfigured)
            {
                _logger.LogWarning("WhatsApp is not configured. Set WhatsApp:PhoneNumberId and WhatsApp:AccessToken.");
                return false;
            }

            if (string.IsNullOrWhiteSpace(to) || string.IsNullOrWhiteSpace(body))
            {
                return false;
            }

            var url = $"https://graph.facebook.com/{_apiVersion}/{_phoneNumberId}/messages";
            var payload = new
            {
                messaging_product = "whatsapp",
                recipient_type = "individual",
                to,
                type = "text",
                text = new { preview_url = false, body }
            };

            using var request = new HttpRequestMessage(HttpMethod.Post, url);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _accessToken);
            request.Content = new StringContent(
                JsonSerializer.Serialize(payload),
                Encoding.UTF8,
                "application/json");

            try
            {
                var client = _httpClientFactory.CreateClient();
                using var response = await client.SendAsync(request, cancellationToken);
                if (!response.IsSuccessStatusCode)
                {
                    var error = await response.Content.ReadAsStringAsync(cancellationToken);
                    _logger.LogWarning(
                        "WhatsApp send failed ({StatusCode}): {Error}",
                        (int)response.StatusCode,
                        error);
                    return false;
                }

                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "WhatsApp send threw an exception for recipient {Recipient}", to);
                return false;
            }
        }
    }
}
