import { BadRequestException } from "@nestjs/common";
import { OutputProtocol } from "@prisma/client";

export function validateChannelOutput(
  protocol: OutputProtocol | undefined,
  outputUrl: string | undefined,
) {
  const selected = protocol || OutputProtocol.HLS;
  if (selected === OutputProtocol.HLS) {
    if (outputUrl)
      throw new BadRequestException("HLS output URL is managed by TAYO");
    return;
  }
  if (!outputUrl)
    throw new BadRequestException(`${selected} output requires outputUrl`);
  let parsed: URL;
  try {
    parsed = new URL(outputUrl);
  } catch {
    throw new BadRequestException("Invalid output URL");
  }
  const expected = selected === OutputProtocol.UDP ? "udp:" : "srt:";
  if (parsed.protocol !== expected)
    throw new BadRequestException(
      `${selected} output requires ${expected}// URL`,
    );
  if (!parsed.hostname || !parsed.port)
    throw new BadRequestException("Output URL requires a host and port");
}
