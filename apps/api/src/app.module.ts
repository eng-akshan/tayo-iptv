import { Module } from "@nestjs/common";
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AuthModule } from "./auth/auth.module";
import { JwtAuthGuard } from "./auth/jwt-auth.guard";
import { RolesGuard } from "./auth/roles.guard";
import { PrismaService } from "./core/prisma.service";
import { QueueService } from "./core/queue.service";
import { EventsGateway } from "./events.gateway";
import { HealthController } from "./health.controller";
import { ChannelsController } from "./channels/channels.controller";
import { ChannelsService } from "./channels/channels.service";
import { SourcesController } from "./sources/sources.controller";
import { SourcesService } from "./sources/sources.service";
import { ProfilesController } from "./profiles.controller";
import { DashboardController } from "./dashboard.controller";
import { MetricsController } from "./metrics.controller";
import { PlaybackController } from "./playback.controller";
import { OperationsController } from "./operations.controller";
import { AuditInterceptor } from "./core/audit.interceptor";
import { NotificationService } from "./core/notification.service";
import { ServerWatchdog } from "./core/server-watchdog.service";
import { SubscribersController } from "./subscribers/subscribers.controller";
import { SubscribersService } from "./subscribers/subscribers.service";
import { DevicesController } from "./subscribers/devices.controller";
import { PlaybackAuthService } from "./subscribers/playback-auth.service";
import { PlaylistsController } from "./subscribers/playlists.controller";
import { EpgController } from "./subscribers/epg.controller";
import { MediaController } from "./media.controller";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";
import { YouTubeSettingsController } from "./youtube-settings.controller";
import { YouTubeSettingsService } from "./youtube-settings.service";
import { AdvertisementsController } from "./advertisements.controller";

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]), AuthModule],
  controllers: [
    HealthController,
    ChannelsController,
    SourcesController,
    ProfilesController,
    DashboardController,
    MetricsController,
    PlaybackController,
    OperationsController,
    SubscribersController,
    DevicesController,
    PlaylistsController,
    EpgController,
    MediaController,
    PaymentsController,
    YouTubeSettingsController,
    AdvertisementsController,
  ],
  providers: [
    PrismaService,
    QueueService,
    EventsGateway,
    ChannelsService,
    SourcesService,
    NotificationService,
    ServerWatchdog,
    SubscribersService,
    PlaybackAuthService,
    PaymentsService,
    YouTubeSettingsService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}
