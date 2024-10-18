import { basename } from "jsr:@std/path";
import { Telegram } from "npm:telegraf";

const tg = new Telegram(Deno.env.get("TG_TOKEN")!);

export const sendTGDocument = async (filePath: string) => {
  console.log("uploading", basename(filePath));

  await tg.sendDocument("1078451781", {
    source: filePath,
    filename: basename(filePath),
  });
};
