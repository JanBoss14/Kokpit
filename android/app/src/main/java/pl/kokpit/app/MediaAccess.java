package pl.kokpit.app;

import android.service.notification.NotificationListenerService;

/** Pusta usługa: Android wymaga jej, żeby dać dostęp do sesji odtwarzaczy. Nie czyta powiadomień. */
public class MediaAccess extends NotificationListenerService {}
