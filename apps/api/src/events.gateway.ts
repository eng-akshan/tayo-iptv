import { JwtService } from "@nestjs/jwt";
import { WebSocketGateway, WebSocketServer } from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import IORedis from "ioredis";
import { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
@WebSocketGateway({
  cors: { origin: process.env.PUBLIC_BASE_URL || "http://localhost:8080" },
})
export class EventsGateway implements OnModuleInit, OnModuleDestroy {
  @WebSocketServer() server!: Server;
  private subscriber = new IORedis(
    process.env.REDIS_URL || "redis://localhost:6379",
  );
  constructor(private jwt: JwtService) {}
  async onModuleInit() {
    await this.subscriber.subscribe("tayo:events");
    this.subscriber.on("message", (_channel, message) => {
      try {
        this.publish(JSON.parse(message));
      } catch {}
    });
  }
  async onModuleDestroy() {
    await this.subscriber.quit();
  }
  async handleConnection(client: Socket) {
    try {
      await this.jwt.verifyAsync(client.handshake.auth?.token, {
        secret: process.env.JWT_ACCESS_SECRET,
      });
    } catch {
      client.disconnect(true);
    }
  }
  publish(event: any) {
    const name = ["channel.status", "server.metric", "alert"].includes(
      event?.type,
    )
      ? event.type
      : "channel.status";
    this.server.emit(name, event);
  }
}
