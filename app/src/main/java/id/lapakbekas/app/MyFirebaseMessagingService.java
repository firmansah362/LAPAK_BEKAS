package id.lapakbekas.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class MyFirebaseMessagingService extends FirebaseMessagingService {

    private static final String CHANNEL_ID = "lapak_bekas_chat";

    @Override
    public void onMessageReceived(RemoteMessage pesan) {
        String judul = pesan.getData().get("title");
        String isi = pesan.getData().get("body");

        if (pesan.getNotification() != null) {
            if (judul == null) {
                judul = pesan.getNotification().getTitle();
            }
            if (isi == null) {
                isi = pesan.getNotification().getBody();
            }
        }

        if (judul == null || judul.isEmpty()) {
            judul = "Lapak Bekas";
        }

        if (isi == null || isi.isEmpty()) {
            isi = "Kamu menerima pesan baru.";
        }

        tampilkanNotifikasi(judul, isi);
    }

    private void tampilkanNotifikasi(String judul, String isi) {
        NotificationManager manager =
                (NotificationManager) getSystemService(NOTIFICATION_SERVICE);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Pesan Lapak Bekas",
                    NotificationManager.IMPORTANCE_HIGH
            );
            manager.createNotificationChannel(channel);
        }

        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);

        PendingIntent pendingIntent = PendingIntent.getActivity(
                this,
                0,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notifikasi = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(judul)
                .setContentText(isi)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(isi))
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .build();

        manager.notify((int) System.currentTimeMillis(), notifikasi);
    }
}
