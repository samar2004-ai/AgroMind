# Notifications (Email/SMS)

## Option gratuite (Email Gmail)
1. Copie `back/smartfarm/.env.example` vers `back/smartfarm/.env`.
2. Dans `.env`, garde:
   - `NOTIFICATIONS_ENABLED=True`
   - `EMAIL_NOTIFICATIONS_ENABLED=True`
   - `SMTP_USERNAME=yourgmail@gmail.com`
   - `SMTP_PASSWORD=<gmail app password>`
3. Laisse `SMTP_HOST` vide: le backend met automatiquement `smtp.gmail.com`.
4. Redemarre le backend.

## Evenements envoyes automatiquement
- demande recue
- demande validee
- installation terminee (compte actif)
- demande refusee
- compte desactive

## SMS
- optionnel (Twilio)
- generalement payant/trial, donc laisse `SMS_NOTIFICATIONS_ENABLED=False` si tu veux 100% gratuit.

