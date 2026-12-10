package com.loopiaz.service;

import com.loopiaz.model.SupportTicket;
import com.loopiaz.model.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
public class EmailTemplateService {

  public static final String LOGO_CONTENT_ID = "loopiaz-logo";
  public static final String LOGO_FILE_NAME = "loopiaz-logo.png";
  private static final String LOGO_CLASSPATH = "assets/loopiaz-logo.png";

  private static final Pattern HEADER_INJECTION_PATTERN = Pattern.compile("([\\r\\n\\u0000]|%0[aAdD])");
  private static final DateTimeFormatter DISPLAY_TIME_FORMAT = DateTimeFormatter.ofPattern("dd MMM yyyy, HH:mm 'UTC'")
      .withZone(ZoneId.of("UTC"));

  private final String projectName;
  private final String baseUrl;
  private final String supportEmail;
  private final byte[] logoPngBytes;
  private final String logoDataUri;

  public EmailTemplateService(
      @Value("${loopiaz.app.name:Loopiaz}") String projectName,
      @Value("${loopiaz.app.base-url:https://loopiaz.com}") String baseUrl,
      @Value("${loopiaz.support.email:supportloopiaz@zenvevet.com}") String supportEmail) {
    this.projectName = sanitizeHeaderValue(projectName, "Loopiaz");
    this.baseUrl = sanitizeUrl(baseUrl, "https://loopiaz.com");
    this.supportEmail = sanitizeHeaderValue(supportEmail, "supportloopiaz@zenvevet.com");
    this.logoPngBytes = loadLogoPngBytes();
    this.logoDataUri = this.logoPngBytes.length > 0
        ? "data:image/png;base64," + Base64.getEncoder().encodeToString(this.logoPngBytes)
        : "";
  }

  private byte[] loadLogoPngBytes() {
    ClassPathResource resource = new ClassPathResource(LOGO_CLASSPATH);
    if (!resource.exists()) {
      return new byte[0];
    }
    try (InputStream in = resource.getInputStream()) {
      return in.readAllBytes();
    } catch (IOException ex) {
      return new byte[0];
    }
  }

  public byte[] getLoopiazLogoPngBytes() {
    return logoPngBytes;
  }

  public String renderForBrowserPreview(String htmlBody) {
    if (htmlBody == null || logoDataUri.isEmpty()) {
      return htmlBody != null ? htmlBody : "";
    }
    return htmlBody.replace("cid:" + LOGO_CONTENT_ID, logoDataUri);
  }

  public record RenderedEmail(String subject, String htmlBody, String textBody) {
  }

  public String getProjectName() {
    return projectName;
  }

  public String getSupportEmail() {
    return supportEmail;
  }

  public String sanitizeHeaderValue(String value, String fallback) {
    if (value == null)
      return fallback;
    String cleaned = HEADER_INJECTION_PATTERN.matcher(value).replaceAll(" ")
        .replaceAll("[\\p{Cntrl}]", " ")
        .replaceAll("\\s+", " ")
        .trim();
    return cleaned.isEmpty() ? fallback : cleaned;
  }

  public boolean containsHeaderInjection(String value) {
    if (value == null)
      return false;
    return value.indexOf('\r') >= 0
        || value.indexOf('\n') >= 0
        || value.indexOf('\u0000') >= 0
        || value.toLowerCase(Locale.ROOT).contains("%0a")
        || value.toLowerCase(Locale.ROOT).contains("%0d");
  }

  public String sanitizeBodyText(String value) {
    if (value == null)
      return "";
    return value.replace("\r\n", "\n")
        .replace('\r', '\n')
        .replaceAll("[\\p{Cntrl}&&[^\\n\\t]]", "")
        .trim();
  }

  private String sanitizeUrl(String url, String fallback) {
    if (url == null || url.isBlank())
      return fallback;
    String cleaned = sanitizeHeaderValue(url, fallback);
    if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
      return cleaned;
    }
    return fallback;
  }

  private String esc(String value) {
    return HtmlUtils.htmlEscape(value != null ? value : "");
  }

  public RenderedEmail renderWelcomeEmail(User user) {
    String userName = sanitizeHeaderValue(user.getName(), "Creator");
    String userEmail = sanitizeHeaderValue(user.getEmail(), "");
    String userPhone = sanitizeHeaderValue(user.getPhone(), "Not provided");
    String subject = sanitizeHeaderValue("Welcome to " + projectName + " – We're Happy to Have You!", "Welcome");

    String textBody = String.join("\n",
        "Dear " + userName + ",",
        "",
        "Welcome to " + projectName + "!",
        "",
        "We're excited to have you as part of our platform.",
        "",
        "Your account has been successfully created, and you can now explore our platform and access its features.",
        "",
        "Your Account Details:",
        "- Name: " + userName,
        "- Registered Email: " + userEmail,
        "- Registered Mobile: " + userPhone,
        "- Account Status: Active",
        "",
        "If you need any assistance, our support team is always available to help.",
        "",
        "Need Help?",
        "Contact our support team at: " + supportEmail,
        "",
        "Thank you for joining us!",
        "",
        "Best Regards,",
        projectName + " Team",
        "",
        "© 2026 " + projectName + ". All rights reserved.");

    String contentHtml = """
        <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#111827;">Dear <strong>%s</strong>,</p>
        <p style="margin:0 0 14px;font-size:16px;font-weight:700;line-height:1.5;color:#0f172a;">Welcome to %s!</p>
        <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">We're excited to have you as part of our platform.</p>
        <p style="margin:0 0 22px;font-size:14px;line-height:1.65;color:#334155;">Your account has been successfully created, and you can now explore our platform and access its features.</p>

        <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin:0 0 22px;">
          <tr>
            <td style="padding:18px 20px;">
              <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#0066f5;margin:0 0 10px;">Your Account Details</div>
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="font-size:13px;color:#1e293b;">
                <tr><td style="padding:4px 0;color:#64748b;width:140px;">Name</td><td style="padding:4px 0;font-weight:600;">%s</td></tr>
                <tr><td style="padding:4px 0;color:#64748b;">Registered Email</td><td style="padding:4px 0;font-weight:600;">%s</td></tr>
                <tr><td style="padding:4px 0;color:#64748b;">Registered Mobile</td><td style="padding:4px 0;font-weight:600;">%s</td></tr>
                <tr><td style="padding:4px 0;color:#64748b;">Account Status</td><td style="padding:4px 0;"><span style="display:inline-block;background:#dcfce7;color:#166534;font-weight:700;font-size:11px;padding:2px 10px;border-radius:999px;">Active</span></td></tr>
              </table>
            </td>
          </tr>
        </table>

        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
          <tr>
            <td style="border-radius:10px;background:#0066f5;">
              <a href="%s" target="_blank" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">Explore %s Studio &rarr;</a>
            </td>
          </tr>
        </table>

        <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">If you need any assistance, our support team is always available to help.</p>
        <div style="background:#f0f7ff;border-left:3px solid #0066f5;padding:12px 16px;border-radius:0 8px 8px 0;margin:0 0 20px;">
          <div style="font-size:12px;font-weight:700;color:#0f172a;margin:0 0 4px;">Need Help?</div>
          <div style="font-size:13px;color:#334155;">Contact our support team at: <a href="mailto:%s" style="color:#0066f5;font-weight:600;text-decoration:none;">%s</a></div>
        </div>

        <p style="margin:0 0 16px;font-size:14px;color:#334155;">Thank you for joining us!</p>
        <p style="margin:0;font-size:14px;line-height:1.6;color:#0f172a;">Best Regards,<br/><strong>%s Team</strong></p>
        """
        .formatted(
            esc(userName),
            esc(projectName),
            esc(userName),
            esc(userEmail),
            esc(userPhone),
            esc(baseUrl),
            esc(projectName),
            esc(supportEmail),
            esc(supportEmail),
            esc(projectName));

    String htmlBody = wrapResponsiveLayout("Welcome to " + esc(projectName), contentHtml);
    return new RenderedEmail(subject, htmlBody, textBody);
  }

  public RenderedEmail renderSupportNotificationEmail(SupportTicket ticket) {
    String ticketId = sanitizeHeaderValue(ticket.getTicketId(), "TKT");
    String userName = sanitizeHeaderValue(ticket.getRequesterName(), "User");
    String userEmail = sanitizeHeaderValue(ticket.getRequesterEmail(), "");
    String ticketSubject = sanitizeHeaderValue(ticket.getSubject(), "Support Request");
    String category = sanitizeHeaderValue(ticket.getCategory(), "Other");
    String description = sanitizeBodyText(ticket.getDescription());
    Instant submittedAt = ticket.getCreatedAt() != null ? ticket.getCreatedAt() : Instant.now();
    String submittedTimeStr = DISPLAY_TIME_FORMAT.format(submittedAt);
    String attachmentRef = ticket.getAttachmentOriginalName() != null && !ticket.getAttachmentOriginalName().isBlank()
        ? sanitizeHeaderValue(ticket.getAttachmentOriginalName(), "Attached file")
        : "None";

    String subject = sanitizeHeaderValue("New Support Request – " + ticketId, "New Support Request");

    String textBody = String.join("\n",
        "New Support Request Received",
        "",
        "Ticket ID: " + ticketId,
        "User Name: " + userName,
        "User Email: " + userEmail,
        "Subject: " + ticketSubject,
        "Issue Category: " + category,
        "Submission Date and Time: " + submittedTimeStr,
        "Attachment Reference: " + attachmentRef,
        "",
        "Issue Description:",
        description,
        "",
        "Please review this ticket in the " + projectName + " Admin Support Console.",
        "",
        "© 2026 " + projectName + ". All rights reserved.");

    String formattedDescHtml = esc(description).replace("\n", "<br/>");
    String contentHtml = """
        <p style="margin:0 0 14px;font-size:15px;font-weight:700;color:#0f172a;">New Support Request Notification</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">A new support request has been submitted on %s. Details are below:</p>

        <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin:0 0 18px;">
          <tr>
            <td style="padding:16px 18px;">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="font-size:13px;color:#1e293b;">
                <tr><td style="padding:5px 0;color:#64748b;width:165px;">Ticket ID</td><td style="padding:5px 0;font-weight:700;color:#0066f5;">%s</td></tr>
                <tr><td style="padding:5px 0;color:#64748b;">User Name</td><td style="padding:5px 0;font-weight:600;">%s</td></tr>
                <tr><td style="padding:5px 0;color:#64748b;">User Email</td><td style="padding:5px 0;font-weight:600;">%s</td></tr>
                <tr><td style="padding:5px 0;color:#64748b;">Subject</td><td style="padding:5px 0;font-weight:600;">%s</td></tr>
                <tr><td style="padding:5px 0;color:#64748b;">Issue Category</td><td style="padding:5px 0;">%s</td></tr>
                <tr><td style="padding:5px 0;color:#64748b;">Submission Time</td><td style="padding:5px 0;">%s</td></tr>
                <tr><td style="padding:5px 0;color:#64748b;">Attachment</td><td style="padding:5px 0;">%s</td></tr>
              </table>
            </td>
          </tr>
        </table>

        <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin:0 0 20px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;margin:0 0 8px;">Issue Description</div>
          <div style="font-size:14px;line-height:1.6;color:#1e293b;">%s</div>
        </div>

        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0;">
          <tr>
            <td style="border-radius:10px;background:#0a0a0a;">
              <a href="%s" target="_blank" style="display:inline-block;padding:11px 22px;font-size:13px;font-weight:600;color:#bef264;text-decoration:none;border-radius:10px;">Open %s Admin Dashboard &rarr;</a>
            </td>
          </tr>
        </table>
        """
        .formatted(
            esc(projectName),
            esc(ticketId),
            esc(userName),
            esc(userEmail),
            esc(ticketSubject),
            esc(category),
            esc(submittedTimeStr),
            esc(attachmentRef),
            formattedDescHtml,
            esc(baseUrl),
            esc(projectName));

    String htmlBody = wrapResponsiveLayout("New Support Request – " + esc(ticketId), contentHtml);
    return new RenderedEmail(subject, htmlBody, textBody);
  }

  public RenderedEmail renderSupportConfirmationEmail(SupportTicket ticket) {
    String ticketId = sanitizeHeaderValue(ticket.getTicketId(), "TKT");
    String userName = sanitizeHeaderValue(ticket.getRequesterName(), "Creator");
    String ticketSubject = sanitizeHeaderValue(ticket.getSubject(), "Support Request");
    String category = sanitizeHeaderValue(ticket.getCategory(), "Other");
    String status = sanitizeHeaderValue(ticket.getStatus(), "Open");

    String subject = sanitizeHeaderValue("Support Request Received – " + ticketId, "Support Request Received");

    String textBody = String.join("\n",
        "Dear " + userName + ",",
        "",
        "Thank you for contacting our support team.",
        "",
        "We have successfully received your support request.",
        "",
        "Ticket Details:",
        "- Ticket ID: " + ticketId,
        "- Subject: " + ticketSubject,
        "- Category: " + category,
        "- Status: " + status,
        "",
        "Our support team will review your request and get back to you.",
        "",
        "Thank you for your patience.",
        "",
        "Best Regards,",
        projectName + " Support Team",
        "",
        "Official Support Email: " + supportEmail,
        "© 2026 " + projectName + ". All rights reserved.");

    String contentHtml = """
        <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#111827;">Dear <strong>%s</strong>,</p>
        <p style="margin:0 0 12px;font-size:14px;line-height:1.65;color:#334155;">Thank you for contacting our support team.</p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.65;color:#334155;">We have successfully received your support request.</p>

        <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin:0 0 22px;">
          <tr>
            <td style="padding:18px 20px;">
              <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#0066f5;margin:0 0 10px;">Ticket Details</div>
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="font-size:13px;color:#1e293b;">
                <tr><td style="padding:4px 0;color:#64748b;width:130px;">Ticket ID</td><td style="padding:4px 0;font-weight:700;color:#0066f5;">%s</td></tr>
                <tr><td style="padding:4px 0;color:#64748b;">Subject</td><td style="padding:4px 0;font-weight:600;">%s</td></tr>
                <tr><td style="padding:4px 0;color:#64748b;">Category</td><td style="padding:4px 0;">%s</td></tr>
                <tr><td style="padding:4px 0;color:#64748b;">Status</td><td style="padding:4px 0;"><span style="display:inline-block;background:#dbeafe;color:#1d4ed8;font-weight:700;font-size:11px;padding:2px 10px;border-radius:999px;">%s</span></td></tr>
              </table>
            </td>
          </tr>
        </table>

        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">
          <tr>
            <td style="border-radius:10px;background:#0066f5;">
              <a href="%s" target="_blank" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">Track Your Support Request &rarr;</a>
            </td>
          </tr>
        </table>

        <p style="margin:0 0 12px;font-size:14px;line-height:1.65;color:#334155;">Our support team will review your request and get back to you.</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#334155;">Thank you for your patience.</p>
        <p style="margin:0;font-size:14px;line-height:1.6;color:#0f172a;">Best Regards,<br/><strong>%s Support Team</strong></p>
        """
        .formatted(
            esc(userName),
            esc(ticketId),
            esc(ticketSubject),
            esc(category),
            esc(status),
            esc(baseUrl),
            esc(projectName));

    String htmlBody = wrapResponsiveLayout("Support Request Received – " + esc(ticketId), contentHtml);
    return new RenderedEmail(subject, htmlBody, textBody);
  }

  private String wrapResponsiveLayout(String title, String innerHtml) {
    String topLogoHtml = logoPngBytes.length > 0
        ? "<img src=\"cid:%s\" alt=\"%s\" width=\"114\" height=\"38\" style=\"display:block;width:114px;height:38px;border:0;outline:none;text-decoration:none;\" />"
            .formatted(LOGO_CONTENT_ID, esc(projectName))
        : "<span style=\"display:inline-block;background:#0066f5;color:#ffffff;font-weight:800;font-size:14px;padding:6px 10px;border-radius:8px;letter-spacing:0.04em;vertical-align:middle;margin-right:10px;\">LPZ</span><span style=\"color:#ffffff;font-size:20px;font-weight:800;letter-spacing:-0.02em;vertical-align:middle;\">%s</span>"
            .formatted(esc(projectName));

    String bottomLogoHtml = logoPngBytes.length > 0
        ? "<div style=\"margin:0 0 10px;\"><img src=\"cid:%s\" alt=\"%s\" width=\"84\" height=\"28\" style=\"display:inline-block;width:84px;height:28px;border:0;outline:none;text-decoration:none;\" /></div>"
            .formatted(LOGO_CONTENT_ID, esc(projectName))
        : "";

    return """
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>%s</title>
          <style>
            @media only screen and (max-width: 600px) {
              .email-container { width: 100%% !important; border-radius: 0 !important; }
              .email-pad { padding: 24px 18px !important; }
            }
          </style>
        </head>
        <body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
          <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:28px 12px;">
            <tr>
              <td align="center">
                <table role="presentation" class="email-container" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%%;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 16px rgba(15,23,42,0.05);">
                  <!-- Brand Header with Top Loopiaz Logo -->
                  <tr>
                    <td style="background:#0a0a0a;padding:20px 32px;border-bottom:3px solid #bef264;">
                      <table role="presentation" width="100%%" cellpadding="0" cellspacing="0">
                        <tr>
                          <td valign="middle">
                            %s
                          </td>
                          <td align="right" valign="middle" style="color:#bef264;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">
                            Film &amp; Crew Platform
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <!-- Content -->
                  <tr>
                    <td class="email-pad" style="padding:32px;">
                      %s
                    </td>
                  </tr>
                  <!-- Footer with Bottom Loopiaz Logo -->
                  <tr>
                    <td style="background:#f8fafc;padding:22px 32px;border-top:1px solid #e2e8f0;text-align:center;">
                      %s
                      <p style="margin:0 0 6px;font-size:12px;color:#475569;">
                        Official Support: <a href="mailto:%s" style="color:#0066f5;text-decoration:none;font-weight:600;">%s</a>
                      </p>
                      <p style="margin:0;font-size:11px;color:#94a3b8;">
                        &copy; 2026 %s. Made for the people behind the frame. All rights reserved.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
        </html>
        """
        .formatted(
            title,
            topLogoHtml,
            innerHtml,
            bottomLogoHtml,
            esc(supportEmail),
            esc(supportEmail),
            esc(projectName));
  }
}
