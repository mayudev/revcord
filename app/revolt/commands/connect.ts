import { RevoltCommand } from "../../models/interfaces";
import universalExecutor, { ConnectionError } from "../../universalExecutor";
import { Message } from "stoat.js";
import npmlog from "npmlog";

export class ConnectCommand implements RevoltCommand {
  data = {
    name: "connect",
    description: "Connect this Revolt channel to a specified Discord channel",
    usage: "rc!connect <Discord channel ID or name>",
  };

  async execute(
    message: Message,
    args: string,
    executor: universalExecutor,
  ): Promise<void> {
    const target = args;

    if (!args) {
      await message.reply("Error! You didn't provide a channel");
      return;
    }

    // Permission check
    if (message.channel?.server?.owner?.id === message.authorId) {
      try {
        await executor.connect(target, message.channelId);
        await message.reply("Channels are now connected!");
      } catch (e) {
        if (e instanceof ConnectionError) {
          await message.reply("Error! " + e.message);
        } else {
          await message.reply("Something went very wrong. Check the logs.");
          npmlog.error(
            "Stoat",
            "An error occurred while disconnecting channels",
          );
          npmlog.error("Stoat", "Error:", e);
        }
      }
    } else {
      await message.reply("Error! You don't have enough permissions.");
    }
  }
}
