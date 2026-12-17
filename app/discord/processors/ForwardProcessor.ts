import { Trait } from "app/universal/Message";
import { Client, Message } from "discord.js";
import { DiscordMessageProcessor } from "./DiscordMessageProcessor";
import { ReplyTrait } from "app/universal/traits/ReplyTrait";
import { AttachmentTrait } from "app/universal/traits/AttachmentTrait";

export class ForwardProcessor extends DiscordMessageProcessor {
  constructor(client: Client) {
    super(client);
  }

  async handle(message: Message): Promise<Trait[]> {
    const traits: Trait[] = [];

    if (message.messageSnapshots.size > 0) {
      const referenced = message.messageSnapshots.at(0);
      if (referenced) {
        // TODO format content
        // Prepare reply embed
        const formattedContent = referenced.content;

        const reply = new ReplyTrait().setContent(formattedContent);

        if (referenced.attachments.first() != null) {
          const attachment = new AttachmentTrait().setUrl(
            referenced.attachments.first()!.url,
          );
          reply.setAttachment(attachment);
        }

        traits.push(reply);
      }
    }

    return traits;
  }
}
