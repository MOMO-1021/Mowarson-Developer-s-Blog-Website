"use client";

import { createAuthClient } from "@neon/auth/next";

export const readerAuthClient = createAuthClient();

export {
  clearReaderSessionHint,
  hasReaderSessionHint,
  setReaderSessionHint,
} from "./hint";
