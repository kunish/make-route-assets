import { basename } from "jsr:@std/path";
import { Telegram } from "npm:telegraf";

const tg = new Telegram(Deno.env.get("TG_TOKEN")!);

export const sendTGDocument = async (filepath: string) => {
  await tg.sendDocument("1078451781", {
    source: filepath,
    filename: basename(filepath),
  });
};
