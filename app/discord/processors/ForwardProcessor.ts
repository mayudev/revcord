import { Trait } from "app/universal/Message";
import { Client, Message } from "discord.js";
import { DiscordMessageProcessor } from "./DiscordMessageProcessor";

export class ForwardProcessor extends DiscordMessageProcessor {
  constructor(client: Client) {
    super(client);
  }

  async handle(message: Message): Promise<Trait[]> {
    const traits: Trait[] = [];

    if (message.messageSnapshots.size > 0) {
      const referenced = message.messageSnapshots.at(0);
      if (referenced) {
        // TODO handle attachments
        //const ids = await uploadAttachments(revolt, referenced.attachments);

        // TODO format content
        // Prepare reply embed
        const formattedContent = referenced.content;
      }
    }

    return traits;
  }
}
