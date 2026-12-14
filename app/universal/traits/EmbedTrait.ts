import { fitOrEmpty, truncate } from "app/util/truncate";
import { Trait, TraitType } from "../Message";
import { API } from "stoat.js";
import { EmbedBuilder, HexColorString } from "discord.js";

interface Field {
  name: string;
  content: string;
}

export class EmbedTrait extends Trait {
  private _title?: string;
  private _description?: string;
  private _color?: HexColorString;
  private _url?: string;
  private _author?: string;
  private _iconURL?: string;
  private _footer?: string;

  private fields: Field[] = [];

  constructor() {
    super(TraitType.EMBED);
  }

  setTitle(title: string): this {
    this._title = title;
    return this;
  }

  setDescription(val: string): this {
    this._description = val;
    return this;
  }

  setColor(color: HexColorString): this {
    this._color = color;
    return this;
  }

  setUrl(url: string): this {
    this._url = url;
    return this;
  }

  setAuthor(author: string): this {
    this._author = author;
    return this;
  }

  setIconURL(iconURL: string): this {
    this._iconURL = iconURL;
    return this;
  }

  setFooter(footer: string): this {
    this._footer = footer;
    return this;
  }

  toDiscordEntity(): EmbedBuilder {
    const embed = new EmbedBuilder();

    if (this._title) embed.setTitle(this._title);
    if (this._description) embed.setDescription(this._description);
    if (this._author)
      embed.setAuthor({
        name: this._author,
        url: this._iconURL ?? undefined,
      });
    if (this._color) embed.setColor(this._color);
    if (this._footer)
      embed.setFooter({
        text: this._footer,
      });
    if (this._url) embed.setURL(this._url);

    return embed;
  }

  toStoatEntity(): API.SendableEmbed {
    let result: API.SendableEmbed = {};

    let content = "";

    // Apply title
    if (this._title) result.title = truncate(this._title, 100);
    if (this._url) result.url = this._url;
    if (this._description) content += this._description + "\n\n";
    if (this._iconURL) result.icon_url = fitOrEmpty(this._iconURL, 128);
    if (this._color) result.colour = fitOrEmpty(this._color, 128);
    if (this._footer) content += "\n> " + this._footer + "\n";

    // Process fields
    this.fields.forEach((field) => {
      // Fix formatting
      let name = field.name.replaceAll("```", "\n```\n");

      // Append to content string
      content += name + "\n";

      let fieldContent = field.content.replaceAll("```", "\n```\n");

      content += fieldContent + "\n";
    });

    // the offset is required for some reason. this needs to be investigated further
    const desc = truncate(content, 1900);

    if (desc.trim().length > 0) {
      result.description = desc;
    }

    return result;
  }
}
