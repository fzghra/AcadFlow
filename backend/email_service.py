import os
import smtplib
from email.message import EmailMessage


def send_reset_code_email(to_email: str, reset_code: str) -> dict:
	"""Send a password reset code through SMTP, or log it in development mode."""
	smtp_host = os.getenv("SMTP_HOST")
	smtp_port = int(os.getenv("SMTP_PORT", "587"))
	smtp_user = os.getenv("SMTP_USER")
	smtp_password = os.getenv("SMTP_PASSWORD")
	from_email = os.getenv("SMTP_FROM", smtp_user or "noreply@acadflow.local")

	subject = "AcadFlow - Şifre Sıfırlama Doğrulama Kodu"
	body = (
		f"Merhaba,\n\n"
		f"AcadFlow hesabınız için şifre sıfırlama doğrulama kodunuz: {reset_code}\n"
		f"Bu kod 15 dakika boyunca geçerlidir.\n\n"
		"Eğer bu talebi siz oluşturmadıysanız bu e-postayı dikkate almayın."
	)

	if smtp_host and smtp_user and smtp_password:
		message = EmailMessage()
		message["Subject"] = subject
		message["From"] = from_email
		message["To"] = to_email
		message.set_content(body)

		with smtplib.SMTP(smtp_host, smtp_port) as server:
			server.starttls()
			server.login(smtp_user, smtp_password)
			server.send_message(message)

		return {"delivery": "smtp", "recipient": to_email}

	print(f"[DEV EMAIL] Alıcı: {to_email} | Şifre Sıfırlama Kodu: {reset_code}")
	return {"delivery": "console_dev", "recipient": to_email}
