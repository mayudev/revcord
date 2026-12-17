import { Main } from "app/Main";
import { Platform, Trait } from "app/universal/Message";
import { LocalReplyTrait } from "app/universal/traits/LocalReplyTrait";
import { Client, Message, TextChannel } from "discord.js";
import { DiscordMessageProcessor } from "./DiscordMessageProcessor";
import { ReplyTrait } from "app/universal/traits/ReplyTrait";
import npmlog from "npmlog";
import { AttachmentTrait } from "app/universal/traits/AttachmentTrait";

export class ReplyProcessor extends DiscordMessageProcessor {
  constructor(client: Client) {
    super(client);
  }

  async handle(message: Message): Promise<Trait[]> {
    const traits: Trait[] = [];

    // Handle replies
    if (message.reference && message.messageSnapshots.size === 0) {
      // Find if reply refers to a bridged Stoat message
      const crossPlatformReference = Main.revoltCache.find(
        (cached) => cached.createdMessage === message.reference?.messageId,
      );

      if (crossPlatformReference) {
        const localPing = new LocalReplyTrait(Platform.STOAT).setMessageId(
          crossPlatformReference.parentMessage,
        );
        traits.push(localPing);
      } else {
        const samePlatformReference = Main.discordCache.find(
          (cached) => cached.parentMessage === message.reference?.messageId,
        );

        if (samePlatformReference) {
          const localPing = new LocalReplyTrait(Platform.STOAT).setMessageId(
            samePlatformReference.createdMessage,
          );
          traits.push(localPing);
        } else {
          // Fallback - this happens when someone replies to a message
          // that is not in the cache.
          try {
            const sourceChannel = await this._client.channels.fetch(
              message.reference!.channelId,
            );

            if (sourceChannel instanceof TextChannel) {
              const referenced = await sourceChannel.messages.fetch(
                message.reference?.messageId!,
              );

              // TODO format content in a similar manner
              const formattedContent = referenced.content;

              const reply = new ReplyTrait()
                .setContent(formattedContent)
                .setAvatarURL(referenced.author.avatarURL()!)
                .setUsername(referenced.author.username);

              if (referenced.attachments.first() != null) {
                const attachment = new AttachmentTrait().setUrl(
                  referenced.attachments.first()!.url,
                );
                reply.setAttachment(attachment);
              }

              traits.push(reply);
            }
          } catch (e) {
            npmlog.warn(
              "Discord",
              'Bot lacks the "View message history" permission.',
            );
            npmlog.warn("Discord", "Error:", e);
          }
        }
      }
    }

    return traits;
  }
}
