import {
  Client as DiscordClient,
  EmbedBuilder,
  TextChannel,
  Webhook,
} from "discord.js";
import npmlog from "npmlog";
import { Client as RevoltClient, Message } from "stoat.js";
import {
  AttachmentType,
  Mapping,
  ReplyObject,
  RevoltSourceParams,
} from "./models/interfaces";
import { Main } from "./Main";
import {
  RevoltChannelPattern,
  RevoltEmojiPattern,
  RevoltPingPattern,
} from "./util/regex";

/**
 * This file contains code taking care of things from Revolt to Discord
 * Revolt => Discord
 */

/**
 * Format a Revolt message with all attachments to Discord-friendly format
 * @param revolt Revolt client
 * @param message Revolt message object
 * @param ping ID of the user to ping
 * @returns Formatted string
 */
async function formatMessage(revolt: RevoltClient, message: Message) {
  let messageString = "";
  let content = message.content.toString();

  // Handle pings
  const pings = content.match(RevoltPingPattern);
  if (pings && message.mentionIds) {
    for (const ping of pings) {
      const matched = RevoltPingPattern.exec(ping);
      RevoltPingPattern.lastIndex = 0;

      // Extract the mentioned member's ID and look for it in mentions
      if (matched != null && matched.groups != null) {
        const id = matched.groups["id"];

        if (id) {
          const match = message.mentionIds.find((mention) => mention === id);
          if (match) {
            // TODO make this work again
            // [fetchMember](https://developers.stoat.chat/api-reference/#tag/server-members/GET/servers/{server_id}/members/{member_id}) endpoint is exhibiting undefined behavior
            // and not returning any data beyond server and user id and joined_at.
            // Could use fetchMembers, but the design needs to be reevaluated to make it work efficiently on big servers as well.
          }
        }
      }
    }
  }

  // Handle channel mentions
  const channelMentions = content.match(RevoltChannelPattern);
  if (channelMentions) {
    for (const mention of channelMentions) {
      const channel = RevoltChannelPattern.exec(mention);
      RevoltChannelPattern.lastIndex = 0;

      if (channel != null && channel.groups != null) {
        const channelId = channel.groups["id"];
        if (channelId) {
          try {
            const channelData = await revolt.channels.fetch(channelId);
            content = content.replace(mention, "#" + channelData.name);
          } catch {}
        }
      }
    }
  }

  // Handle emojis
  const emojis = content.match(RevoltEmojiPattern);
  if (emojis) {
    emojis.forEach((emoji, i) => {
      const dissected = RevoltEmojiPattern.exec(emoji);

      RevoltEmojiPattern.lastIndex = 0;

      if (dissected != null && dissected.groups != null) {
        const emojiId = dissected.groups["id"];

        if (emojiId) {
          let emojiUrl: string;

          // Limited to 3 to stop bombing with links
          if (i < 3) {
            const REVOLT_ATTACHMENT_URL =
              process.env.REVOLT_ATTACHMENT_URL || "https://autumn.revolt.chat";
            emojiUrl = `${REVOLT_ATTACHMENT_URL}/emojis/${encodeURIComponent(
              emojiId,
            )}?width=32&quality=lossless`;
            content = content.replace(emoji, emojiUrl);
          }
        }
      }
    });
  }

  messageString += content + "\n";

  // Handle attachments
  if (message.attachments && Array.isArray(message.attachments)) {
    message.attachments.forEach((attachment) => {
      messageString += attachment.createFileURL() + "\n";
    });
  }

  return messageString;
}

/**
 * Find a relevant mapping and direct a Revolt message to Discord
 * @param discord Discord client
 * @param revolt Revolt client
 * @param message Revolt message object
 */
export async function handleRevoltMessage(
  discord: DiscordClient,
  revolt: RevoltClient,
  message: Message,
  target: Mapping,
) {
  try {
    const channel = await discord.channels.fetch(target.discord);

    if (channel instanceof TextChannel) {
      const webhook = Main.webhooks.find(
        (webhook) => webhook.name === "revcord-" + target.revolt,
      );

      if (!webhook) {
        throw new Error("No webhook in channel Discord#" + channel.name);
      }

      // Handle replies
      const reply_ids = message.replyIds;
      let reply: ReplyObject;

      if (reply_ids) {
        const crossPlatformReference = Main.discordCache.find(
          (cached) => cached.createdMessage === reply_ids[0],
        );

        if (crossPlatformReference) {
          // Find Discord message that's being replied to
          const referencedMessage = await channel.messages.fetch(
            crossPlatformReference.parentMessage,
          );

          // Parse attachments
          let attachments: AttachmentType[] = [];

          if (referencedMessage.attachments.first()) {
            attachments.push("file");
          }

          if (referencedMessage.embeds.length > 0) {
            attachments.push("embed");
          }

          const replyObject: ReplyObject = {
            pingable: false,
            entity:
              referencedMessage.author.username +
              "#" +
              referencedMessage.author.discriminator,
            entityImage: referencedMessage.author.avatarURL() ?? undefined,
            content: referencedMessage.content,
            originalUrl: referencedMessage.url,
            attachments: attachments ? attachments : [],
            embedType: "reply",
          };

          reply = replyObject;
        } else {
          try {
            const channel = revolt.channels.get(target.revolt);
            const message = await channel?.fetchMessage(reply_ids[0]);

            if (message) {
              // Parse attachments
              let attachments: AttachmentType[] = [];

              if (message?.attachments !== null) {
                attachments.push("file");
              }

              const replyObject: ReplyObject = {
                pingable: false,
                entity: message.author?.username ?? "",
                entityImage: message.author?.avatarURL,
                content: message.content.toString(),
                attachments: attachments ? attachments : [],
                embedType: "reply",
              };

              reply = replyObject;
            }
          } catch {}
        }
      }

      let messageString = await formatMessage(revolt, message);

      let embed =
        reply! &&
        new EmbedBuilder()
          .setColor("#5875e8")
          .setAuthor({ name: reply.entity! /* , iconURL: reply.entityImage*/ });

      // Add original message URL and content
      if (reply! && reply.content) {
        if (reply.originalUrl) {
          embed?.setDescription(
            `[**Reply to:**](${reply.originalUrl}) ` + reply.content,
          );
        } else {
          embed?.setDescription(`**Reply to**: ` + reply.content);
        }
      } else if (reply! && reply.originalUrl) {
        embed?.setDescription(`[**Reply to**](${reply.originalUrl})`);
      }

      // Add attachments field
      if (reply! && reply.attachments.length > 0) {
        embed?.setFooter({
          text: "contains " + reply.attachments.map((a) => a + " "),
        });
      }

      const avatarURL = message.author?.avatarURL;

      await sendDiscordMessage(
        webhook,
        {
          messageId: message.id,
          authorId: message.authorId!,
          channelId: message.channelId,
        },
        messageString,
        message.author?.username ?? "",
        avatarURL ?? "",
        embed,
        false,
      );
    }
  } catch (e) {
    npmlog.error("Discord", "Couldn't send a message to Discord");
    npmlog.error("Discord", "Error:", e);
  }
}

/**
 * Send a message to Discord
 * @param webhook Discord webhook
 * @param sourceParams Revolt source message params
 * @param content Target message content
 * @param username Username for webhook
 * @param avatarURL Avatar URL for webhook
 * @param embed Embed for webhook
 * @param allowUserPing Whether to allow user pings
 */
export async function sendDiscordMessage(
  webhook: Webhook,
  sourceParams: RevoltSourceParams,
  content: string,
  username: string,
  avatarURL: string,
  embed: EmbedBuilder | null,
  allowUserPing: boolean,
) {
  const webhookMessage = await webhook.send({
    content,
    username,
    avatarURL,
    embeds: embed ? [embed] : [],
    allowedMentions: {
      parse: allowUserPing ? ["users"] : [],
    },
  });

  Main.revoltCache.push({
    parentMessage: sourceParams.messageId,
    parentAuthor: sourceParams.authorId,
    channelId: sourceParams.channelId,
    createdMessage: webhookMessage.id,
  });
}

/**
 * Handle Revolt message update and update the relevant message in Discord
 * @param revolt Revolt client
 * @param message Discord message object
 */
export async function handleRevoltMessageUpdate(
  revolt: RevoltClient,
  message: Message,
) {
  // Find target Discord channel
  const target = Main.mappings.find(
    (mapping) => mapping.revolt === message.channelId,
  );

  if (target) {
    try {
      const cachedMessage = Main.revoltCache.find(
        (cached) => cached.parentMessage === message.id,
      );

      if (cachedMessage) {
        const webhook = Main.webhooks.find(
          (webhook) => webhook.name === "revcord-" + target.revolt,
        );

        if (webhook) {
          const messageString = await formatMessage(revolt, message);

          await webhook.editMessage(cachedMessage.createdMessage, {
            content: messageString,
          });
        }
      }
    } catch (e) {
      npmlog.error("Discord", "Failed to edit message");
      npmlog.error("Discord", "Error:", e);
    }
  }
}

/**
 * Handle Revolt message delete and delete the relevant message in Discord
 * @param revolt Revolt client
 * @param messageId Deleted Revolt message ID
 */
export async function handleRevoltMessageDelete(
  revolt: RevoltClient,
  messageId: string,
) {
  // Find target Discord channel
  const cachedMessage = Main.revoltCache.find(
    (cached) => cached.parentMessage === messageId,
  );

  if (cachedMessage) {
    try {
      const target = Main.mappings.find(
        (mapping) => mapping.revolt === cachedMessage.channelId,
      );

      if (target) {
        const webhook = Main.webhooks.find(
          (webhook) => webhook.name === "revcord-" + target.revolt,
        );

        if (webhook) {
          await webhook.deleteMessage(cachedMessage.createdMessage);

          // TODO remove from cache
        }
      }
    } catch (e) {
      npmlog.error("Discord", "Failed to delete message");
      npmlog.error("Discord", "Error:", e);
    }
  }
}
