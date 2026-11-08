# Supabase (proyecto yvisjbafsgwmfbemwttl)

- `public.eventos`: contador de visitas (solo inserción anónima). Vista `eventos_reales` sin robots.
- `public.alertas`: alertas de precio. Cada persona (Supabase Auth, enlace al correo) ve y maneja solo las suyas (RLS).
- `functions/enviar-alertas`: lee https://vitrinahn.shop/catalog.json y manda un correo (Resend) a quien tenga un
  producto que bajó. Necesita el secreto `RESEND_API_KEY` en *Edge Functions → Secrets*; sin él corre en modo prueba.
- pg_cron `enviar-alertas`: llama a la función cada hora (minuto 25).
- Auth: Site URL `https://vitrinahn.shop`, Redirect URLs `https://vitrinahn.shop/**`. SMTP propio (Resend) para que
  los correos de acceso no tengan el límite del correo de prueba de Supabase.
