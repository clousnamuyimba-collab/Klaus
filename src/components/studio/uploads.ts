"use client";

import { generateUploadButton } from "@uploadthing/react";
import type { AppFileRouter } from "@/lib/uploadthing";

export const UploadButton = generateUploadButton<AppFileRouter>();
