import {
  Client as DiscordClient,
  Collection,
  GatewayIntentBits,
} from "discord.js";
import { Client as RevoltClient } from "stoat.js";
import { REST } from "@discordjs/rest";
import npmlog from "npmlog";

import { Main } from "./Main";
import {
  handleDiscordMessage,
  handleDiscordMessageDelete,
  handleDiscordMessageUpdate,
} from "./discord";
import {
  handleRevoltMessage,
  handleRevoltMessageDelete,
  handleRevoltMessageUpdate,
} from "./revolt";
import { registerSlashCommands } from "./discord/commands/slash";
import {
  DiscordCommand,
  PartialDiscordMessage,
  RevoltCommand,
} from "./models/interfaces";
import { slashCommands } from "./discord/commands/commands";
import UniversalExecutor from "./universalExecutor";
import { revoltCommands } from "./revolt/commands/commands";
import { initiateDiscordChannel } from "./discord/registration";

export class Bot {
  private discord: DiscordClient;
  private revolt: RevoltClient;
  private commands: Collection<string, DiscordCommand>;
  private rest: REST;
  private commandsJson: any;
  // ah yes, using discord.js collections for revolt commands
  private revoltCommands: Collection<string, RevoltCommand>;
  private executor: UniversalExecutor;

  constructor(private usingJsonMappings: boolean) {}

  public async start() {
    this.setupDiscordBot();
    this.setupRevoltBot();
  }

  setupDiscordBot() {
    if (!process.env.DISCORD_TOKEN) {
      npmlog.error("Discord", "Token has not been provided");
      return;
    }

    this.discord = new DiscordClient({
      // I must have GuildMessages to make it working again, thank you discord.js!
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMessages,
      ],
      allowedMentions: {
        parse: [],
      },
    });

    this.discord.once("ready", () => {
      if (!this.discord.user) {
        npmlog.error("Discord", "no discord user");
        return;
      }

      npmlog.info(
        "Discord",
        `Logged in as ${this.discord.user.username}#${this.discord.user.discriminator}`,
      );

      // Register slash commands
      this.rest = new REST().setToken(process.env.DISCORD_TOKEN!);

      this.executor = new UniversalExecutor(this.discord, this.revolt);

      // Initialize slash commands collection
      this.commands = new Collection();

      // Insert exported slash commands into the collection
      slashCommands.map((command) => {
        this.commands.set(command.data.name, command);
      });

      // Convert commands into REST-friendly format
      this.commandsJson = this.commands.map((command) => command.data.toJSON());

      // Do not allow commands when using mappings.json mode.
      if (!this.usingJsonMappings) {
        // Register commands for each guild
        this.discord.guilds.cache.forEach((guild) => {
          registerSlashCommands(
            this.rest,
            this.discord,
            guild.id,
            this.commandsJson,
          );
        });
      }

      // Create webhooks
      Main.mappings.forEach(async (mapping) => {
        try {
          const channel = this.discord.channels.cache.get(mapping.discord);
          if (!channel) {
            npmlog.error(
              "Discord",
              "Mapping for channel %s missing",
              mapping.discord,
            );
            return;
          }

          await initiateDiscordChannel(channel, mapping);
        } catch (e) {
          npmlog.error(
            "Discord",
            "An error occurred while initializing webhooks",
          );
          npmlog.error("Discord", "Error:", e);
        }
      });
    });

    this.discord.on("interactionCreate", async (interaction) => {
      if (!interaction.isCommand() || this.usingJsonMappings) return;

      const command = this.commands.get(interaction.commandName);

      if (!command) {
        npmlog.info("Discord", "no command");
        return;
      }

      try {
        await command.execute(interaction, this.executor);
      } catch (e) {
        npmlog.error("Discord", "Error while executing slash command");
        npmlog.error("Discord", "Error:", e);
      }
    });

    this.discord.on("guildCreate", (guild) => {
      if (!this.usingJsonMappings) {
        // Register slash commands in newly added server
        registerSlashCommands(
          this.rest,
          this.discord,
          guild.id,
          this.commandsJson,
        );
      }
    });

    this.discord.on("messageCreate", (message) => {
      handleDiscordMessage(this.revolt, this.discord, message);
    });

    // Debugging
    if (process.env.DEBUG && !isNaN(Number(process.env.DEBUG))) {
      if (Number(process.env.DEBUG)) {
        this.discord.on("debug", (info) => {
          if (info.toLowerCase().includes("heartbeat")) return;
          npmlog.info("DEBUG", info);
        });
      }
    }

    this.discord.on("messageUpdate", (oldMessage, newMessage) => {
      if (oldMessage.applicationId === this.discord.user!.id) return;

      const partialMessage: PartialDiscordMessage = {
        author: oldMessage.author!,
        attachments: oldMessage.attachments,
        channelId: oldMessage.channelId,
        content: newMessage.content,
        embeds: newMessage.embeds,
        id: newMessage.id,
        mentions: newMessage.mentions,
      };

      handleDiscordMessageUpdate(this.revolt, partialMessage);
    });

    this.discord.on("messageDelete", (message) => {
      if (message.applicationId === this.discord.user!.id) return;

      handleDiscordMessageDelete(this.revolt, message.id);
    });

    this.discord.login(process.env.DISCORD_TOKEN);
  }

  setupRevoltBot() {
    this.revolt = new RevoltClient({
      baseURL: process.env.API_URL,
    });

    this.revolt.on("error", (e) => {
      npmlog.error("Stoat", "Error from Revolt API:", e);
    });

    this.revolt.once("ready", () => {
      npmlog.info("Stoat", `Logged in as ${this.revolt.user!.username}`);

      // Initialize revolt commands
      this.revoltCommands = new Collection();

      // Insert exported Revolt commands into the collection
      revoltCommands.map((command) => {
        this.revoltCommands.set(command.data.name, command);
      });

      // TODO add permissions self-check
      Main.mappings.forEach(async (mapping) => {
        const channel = this.revolt.channels.get(mapping.revolt);
        try {
          if (channel) {
          }
        } catch (e) {
          npmlog.error("Stoat", "Error:", e);
        }
      });
    });

    this.revolt.on("messageCreate", async (message) => {
      if (typeof message.content !== "string") return;

      const target = Main.mappings.find(
        (mapping) => mapping.revolt === message.channelId,
      );

      if (message.content.toString().startsWith("rc!")) {
        // Handle bot command
        const args = message.content.toString().split(" ");
        const commandName = args[0].slice("rc!".length);
        args.shift();
        const arg = args.join(" ");

        // Try to find the command in collection
        if (this.usingJsonMappings) return;

        if (!this.revoltCommands) return;

        const command = this.revoltCommands.get(commandName);

        if (!command) {
          npmlog.info("Stoat", "no command");
          return;
        }

        try {
          await command.execute(message, arg, this.executor);
        } catch (e) {
          npmlog.error("Stoat", "Error while executing command");
          npmlog.error("Stoat", "Error:", e);
        }
      } else if (
        target &&
        message.authorId !== this.revolt.user!.id &&
        (!message.author!.bot || target.allowBots)
      ) {
        handleRevoltMessage(this.discord, this.revolt, message, target);
      }
    });

    this.revolt.on("messageUpdate", async (message) => {
      if (message.author!.bot !== null) return;

      if (typeof message.content != "string") return;

      handleRevoltMessageUpdate(this.revolt, message);
    });

    this.revolt.on("messageDelete", async (message) => {
      handleRevoltMessageDelete(this.revolt, message.id);
    });

    if (!process.env.REVOLT_TOKEN) {
      npmlog.error("Stoat", "Revolt token missing!");
      return;
    }

    this.revolt.loginBot(process.env.REVOLT_TOKEN);
  }
}
