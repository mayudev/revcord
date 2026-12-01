import { Component, ComponentType } from "app/universal/Message";

export class EmojiComponent extends Component {
  private _url: string;

  constructor(url: string) {
    super(ComponentType.EMOJI);
    this._url = url;
  }

  toText(): string {
    return this._url;
  }

  toStoatString(): string {
    return this.toText();
  }

  toDiscordString(): string {
    return this.toText();
  }
}
