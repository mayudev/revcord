import {
  Attachment,
  Channel,
  Collection,
  Client as DiscordClient,
  Message,
  MessageMentions,
  Snowflake,
  TextChannel,
} from "discord.js";
import npmlog from "npmlog";
import { Client, Client as RevoltClient } from "stoat.js";
import { Main } from "./Main";
import { Mapping, PartialDiscordMessage, ReplyObject } from "./interfaces";
import {
  DiscordChannelPattern,
  DiscordEmojiPattern,
  DiscordPingPattern,
  TrailingNewlines,
} from "./util/regex";
import { RevcordEmbed } from "./util/embeds";
import { parseComponentsV2 } from "./util/components";
import { checkWebhookPermissions } from "./util/permissions";
import { truncate } from "./util/truncate";
import Uploader from "revolt-uploader";
/**
 * This file contains code taking care of things from Discord to Revolt
 * Discord => Revolt
 */

/**
 * Format a Discord message with all attachments to Revolt-friendly format
 * @param content message.content
 * @param ping ID of the user to ping
 * @returns Formatted string
 */
function formatMessage(
  content: string,
  mentions: MessageMentions,
  stickerUrl?: string,
) {
  let messageString = "";

  // Handle emojis
  const emojis = content.match(DiscordEmojiPattern);
  if (emojis) {
    emojis.forEach((emoji, i) => {
      const dissected = DiscordEmojiPattern.exec(emoji);

      // reset internal pointer... what is that even
      DiscordEmojiPattern.lastIndex = 0;

      if (dissected != null && dissected.groups != null) {
        const emojiName = dissected.groups["name"];
        const emojiId = dissected.groups["id"];

        if (emojiName && emojiId) {
          let emojiUrl: string = "";

          // Limit displayed emojis to 5 to reduce spam
          if (i < 5) {
            emojiUrl =
              "https://cdn.discordapp.com/emojis/" +
              emojiId +
              ".webp?size=32&quality=lossless";
          }
          content = content.replace(emoji, `[:${emojiName}:](${emojiUrl})`);
        }
      }
    });
  }

  // Handle pings
  const pings = content.match(DiscordPingPattern);
  if (pings) {
    for (const ping of pings) {
      const matched = DiscordPingPattern.exec(ping);
      // reset internal pointer because i'm too lazy to figure out however it works
      DiscordPingPattern.lastIndex = 0;

      // Extract the mentioned member's ID from ping string
      if (matched != null && matched.groups != null) {
        const id = matched.groups["id"];

        if (id) {
          // Find the member among mentions by ID
          if (mentions.members) {
            const match = mentions.members.find((member) => member.id === id);
            // Why? Because if a user is mentioned twice,
            // mentions collection contains only the first mention.

            if (match) {
              content = content.replace(
                ping,
                `[@${match.user.username}#${match.user.discriminator}]()`,
              );
            }
          }
        }
      }
    }
  }

  // Handle channel mentions
  const channelMentions = content.match(DiscordChannelPattern);
  if (channelMentions) {
    for (const [index, mention] of channelMentions.entries()) {
      const match = mentions.channels.at(index);

      if (match && match instanceof TextChannel) {
        content = content.replace(mention, "#" + match.name);
      }
    }
  }

  messageString += content + "\n";

  if (stickerUrl) messageString += stickerUrl + "\n";

  messageString = messageString.replace(TrailingNewlines, "");

  return messageString;
}

/**
 *
 */
async function uploadAttachments(
  stoatClient: Client,
  discordAttachments: Collection<Snowflake, Attachment>,
) {
  const uploader = new Uploader(stoatClient);
  let ids = [];
  try {
    for (let [_, element] of discordAttachments) {
      ids.push(await uploader.uploadUrl(element.url, element.name));
    }
  } catch (e) {
    npmlog.warn("Stoat", "Couldn't add attachment to Stoat");
    npmlog.warn("Stoat", "Error:", e);
  }
  return ids;
}

async function uploadExternalFile(stoatClient: Client, url: string) {
  const uploader = new Uploader(stoatClient);

  const filename = url.split("/").pop()?.split("?")[0] ?? "image";

  return await uploader.uploadUrl(url, filename);
}

/**
 * Find a relevant mapping and direct a Discord message to Revolt
 * @param revolt Revolt client
 * @param discord Discord client
 * @param message Discord message object
 */
export async function handleDiscordMessage(
  revolt: RevoltClient,
  discord: DiscordClient,
  message: Message,
) {
  try {
    // Find target Revolt channel
    const target = Main.mappings.find(
      (mapping) => mapping.discord === message.channelId,
    );

    // Bot check
    if (
      target &&
      message.applicationId !== discord.user!.id &&
      (!message.author.bot || target.allowBots)
    ) {
      // Prepare masquerade
      const mask = {
        // Support for new username system
        name: truncate(
          message.author.username +
            (message.author.discriminator.length === 1
              ? ""
              : "#" + message.author.discriminator),
          32,
        ),
        avatar: message.author.avatarURL(),
      };
      // Handle replies
      const reference = message.reference;
      let replyPing: string = "";

      let replyEmbed: ReplyObject;

      if (reference && message.messageSnapshots.size === 0) {
        // Find cross-platform replies
        const crossPlatformReference = Main.revoltCache.find(
          (cached) => cached.createdMessage === reference.messageId,
        );

        if (crossPlatformReference) {
          replyPing = crossPlatformReference.parentMessage;
        } else {
          // Find same-platform replies
          const samePlatformReference = Main.discordCache.find(
            (cached) => cached.parentMessage === reference.messageId,
          );

          if (samePlatformReference) {
            replyPing = samePlatformReference.createdMessage;
          } else {
            // Fallback - this happens when someone replies to a message
            // that was sent before the bot was started

            // Wrap in another try-catch since it may fail
            // if the bot doesn't have permission to view message history
            try {
              // Fetch referenced message
              const sourceChannel = await discord.channels.fetch(
                message.reference!.channelId,
              );

              if (sourceChannel instanceof TextChannel) {
                const referenced = await sourceChannel.messages.fetch(
                  message.reference?.messageId!,
                );

                // Prepare reply embed
                const formattedContent = formatMessage(
                  referenced.content,
                  referenced.mentions,
                );

                const ids = await uploadAttachments(
                  revolt,
                  referenced.attachments,
                );
                replyEmbed = {
                  pingable: false,
                  entity:
                    referenced.author.username +
                    "#" +
                    referenced.author.discriminator,
                  entityImage: referenced.author.avatarURL()!,
                  content: formattedContent,
                  attachments: ids,
                  embedType: "reply",
                };

                if (referenced.attachments.first()) {
                  replyEmbed.attachments.push("file");
                  replyEmbed.previewAttachment =
                    referenced.attachments.first()!.url;
                }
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

      // Contains forwarded message
      if (message.messageSnapshots.size > 0) {
        const referenced = message.messageSnapshots.at(0);
        if (referenced) {
          const ids = await uploadAttachments(revolt, referenced.attachments);

          // Prepare reply embed
          const formattedContent = formatMessage(
            referenced.content,
            referenced.mentions,
          );

          replyEmbed = {
            pingable: false,
            content: formattedContent,
            attachments: ids,
            embedType: "forward",
          };

          const firstAttachment = referenced.attachments.first();
          if (firstAttachment) {
            replyEmbed.attachments.push("file");
            replyEmbed.previewAttachment = firstAttachment.url;
          }
        }
      }

      // Sticker
      const sticker = message.stickers.first();
      let stickerUrl = sticker && sticker.url;

      // Prepare message object
      // revolt.js doesn't support masquerade yet, but we can use them using this messy trick.
      const messageObject = {
        masquerade: mask,
        replies: replyPing
          ? [
              {
                id: replyPing,
                mention: false,
              },
            ]
          : [],
      } as any;

      if (replyEmbed!) {
        if (typeof messageObject.embeds === "undefined")
          messageObject.embeds = [];
        messageObject.embeds.push({
          type: "Text",
          icon_url: replyEmbed.entityImage,
          title: replyEmbed.entity,
          description: `**${
            replyEmbed.embedType === "reply" ? "Reply to" : "Forwarded message"
          }**: ${replyEmbed.content}`,
        });
      }

      if (message.embeds.length && message.author.bot) {
        if (typeof messageObject.embeds === "undefined")
          messageObject.embeds = [];

        try {
          const embed = new RevcordEmbed()
            .fromDiscord(message.embeds[0])
            .toRevolt();

          messageObject.embeds.push(embed);
        } catch (e) {
          npmlog.warn("Discord", "Failed to translate embed.");
          npmlog.warn("Discord", "Error:", e);
        }
      }

      const parsed = parseComponentsV2(message);

      const revoltChannel = revolt.channels.get(target.revolt);
      if (!revoltChannel) {
        npmlog.warn("Stoat", "Channel %s not found", target.revolt);
        return;
      }

      let firstSentMessage: any = null;

      const ids = await uploadAttachments(revolt, message.attachments);

      if (parsed.length > 0) {
        for (const part of parsed) {
          if (part.type === "text") {
            if (!part.content!.trim()) continue;

            const sent = await revoltChannel.sendMessage({
              content: part.content,
              masquerade: mask,
              replies: firstSentMessage ? [] : messageObject.replies,
            });

            if (!firstSentMessage) firstSentMessage = sent;
          } else if (part.type === "image" && part.url) {
            const attachmentId = await uploadExternalFile(revolt, part.url);

            const sent = await revoltChannel.sendMessage({
              attachments: [attachmentId],
              masquerade: mask,
            });

            if (!firstSentMessage) firstSentMessage = sent;
          }
        }
      } else {
        const messageString = formatMessage(
          message.content,
          message.mentions,
          stickerUrl,
        );

        const attachmentIds = await uploadAttachments(
          revolt,
          message.attachments,
        );

        messageObject.attachments = attachmentIds;

        messageObject.content = truncate(messageString, 1984);

        messageObject.attachments = attachmentIds;

        const sent = await revoltChannel.sendMessage(messageObject);

        firstSentMessage = sent;
      }

      // Send normal Discord attachments afterwards
      if (ids.length) {
        const stoatAttachmentLimit = 5;

        while (ids.length) {
          await revoltChannel.sendMessage({
            attachments: ids.splice(0, stoatAttachmentLimit),
            masquerade: mask,
          });
        }
      }

      // Cache first message
      if (firstSentMessage) {
        Main.discordCache.push({
          parentMessage: message.id,
          parentAuthor: message.author.id,
          createdMessage: firstSentMessage._id,
          channelId: target.discord,
        });
      }
    }
  } catch (e: any) {
    npmlog.warn("Stoat", "Couldn't send a message to Revolt");

    npmlog.warn(
      "REVOLT ERROR FULL",
      JSON.stringify(
        {
          name: e.name,
          message: e.message!,
          stack: e.stack!,
        },
        null,
        2,
      ),
    );

    if (
      e &&
      "response" in e &&
      e.response &&
      "status" in e.response &&
      e.response.status === 403
    ) {
      npmlog.error(
        "Stoat",
        "It seems the bot doesn't have enough permissions (most likely Masquerade)",
      );
    }
  }
}

/**
 * Handle Discord message update and update the relevant message in Revolt
 * @param revolt Revolt client
 * @param message PartialDiscordMessage object (oldMessage, just content from newMessage)
 */
export async function handleDiscordMessageUpdate(
  revolt: RevoltClient,
  message: PartialDiscordMessage,
) {
  try {
    // Find target Revolt channel
    const target = Main.mappings.find(
      (mapping) => mapping.discord === message.channelId,
    );

    if (target && (target.allowBots || !message.author.bot)) {
      const cachedMessage = Main.discordCache.find(
        (cached) => cached.parentMessage === message.id,
      );

      if (cachedMessage) {
        const messageObject = {} as any;

        const messageString = formatMessage(message.content, message.mentions);

        if (messageString.length > 0) {
          messageObject.content = messageString;
        }

        messageObject.attachments = await uploadAttachments(
          revolt,
          message.attachments,
        );

        if (message.embeds.length && message.author.bot) {
          if (typeof messageObject.embeds === "undefined")
            messageObject.embeds = [];

          try {
            const embed = new RevcordEmbed()
              .fromDiscord(message.embeds[0])
              .toRevolt();

            messageObject.embeds.push(embed);
          } catch (e) {
            npmlog.warn("Discord", "Failed to translate embed.");
            npmlog.warn("Discord", JSON.stringify(message.embeds[0]));
            npmlog.warn("Discord", "Error:", e);
          }
        }

        const channel = revolt.channels.get(target.revolt);
        if (channel) {
          const messageToEdit = await channel.fetchMessage(
            cachedMessage.createdMessage,
          );

          await messageToEdit.edit(messageObject);
        } else {
          npmlog.warn("Stoat", "Failed to edit message %s", message.id);
        }
      }
    }
  } catch (e) {
    npmlog.error("Stoat", "Failed to edit message");
    npmlog.error("Stoat", "Error:", e);
  }
}

/**
 * Handle Discord message delete and delete the relevant message in Revolt
 * @param revolt Revolt client
 * @param messageId Deleted Discord message ID
 */
export async function handleDiscordMessageDelete(
  revolt: RevoltClient,
  messageId: string,
) {
  const cachedMessage = Main.discordCache.find(
    (cached) => cached.parentMessage === messageId,
  );

  if (cachedMessage) {
    try {
      const target = Main.mappings.find(
        (mapping) => mapping.discord === cachedMessage.channelId,
      );

      if (target) {
        const channel = revolt.channels.get(target.revolt);
        if (channel) {
          const messageToDelete = await channel.fetchMessage(
            cachedMessage.createdMessage,
          );

          await messageToDelete.delete();

          // TODO remove from cache
        } else {
          npmlog.warn("Stoat", "Failed to delete message %s", messageId);
        }
      }
    } catch (e) {
      npmlog.error("Stoat", "Failed to delete message");
      npmlog.error("Stoat", "Error:", e);
    }
  }
}

/**
 * Initialize webhook in a Discord channel
 * @param channel A Discord channel
 * @param mapping A mapping pair
 * @throws
 */
export async function initiateDiscordChannel(
  channel: Channel,
  mapping: Mapping,
) {
  if (channel instanceof TextChannel) {
    const selfMember = channel.guild.members.me;
    if (!selfMember) {
      throw new Error("Bot member not found");
    }

    await checkWebhookPermissions(channel, selfMember);

    const webhooks = await channel.fetchWebhooks();

    // Try to find already created webhook
    let webhook = webhooks.find(
      (wh) => wh.name === "revcord-" + mapping.revolt,
    );

    if (!webhook) {
      npmlog.info("Discord", "Creating webhook for Discord#" + channel.name);

      // No webhook found, create one
      webhook = await channel.createWebhook({
        name: `revcord-${mapping.revolt}`,
      });
    }

    Main.webhooks.push(webhook);
  }
}

/**
 * Unregister a Discord channel (when disconnecting)
 */
export async function unregisterDiscordChannel(
  channel: Channel,
  mapping: Mapping,
) {
  if (channel instanceof TextChannel) {
    const selfMember = channel.guild.members.me;
    if (!selfMember) {
      throw new Error("Bot member not found");
    }

    await checkWebhookPermissions(channel, selfMember);

    const webhooks = await channel.fetchWebhooks();

    // Try to find created webhooks
    let webhook = webhooks.find(
      (wh) => wh.name === "revcord-" + mapping.revolt,
    );

    npmlog.info("Discord", "Removing webhook for Discord#" + channel.name);

    // Remove the webhook
    if (webhook) {
      await webhook.delete();

      // Remove from memory
      const i = Main.webhooks.indexOf(webhook);
      Main.webhooks.splice(i, 1);
    }
  }
}
