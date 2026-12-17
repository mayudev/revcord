import { Main } from "../Main";
import { Mapping } from "../models/interfaces";
import { checkWebhookPermissions } from "../util/permissions";
import npmlog from "npmlog";
import { Channel, TextChannel } from "discord.js";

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
