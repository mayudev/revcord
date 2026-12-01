import { Masquerade } from "stoat-api";

export const createMask = (
  username: string,
  avatarURL?: string | null,
): Masquerade => {
  const mask: Masquerade = {};
  mask.name = username;
  if (avatarURL) mask.avatar = avatarURL;
  return mask;
};
