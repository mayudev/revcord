import { Component, ComponentType } from "app/universal/Message";

export class TextComponent extends Component {
  private _contents: string;

  constructor(contents: string) {
    super(ComponentType.TEXT);
    this._contents = contents;
  }

  private toText(): string {
    return this._contents;
  }

  toStoatString(): string {
    return this.toText();
  }

  toDiscordString(): string {
    return this.toText();
  }
}
