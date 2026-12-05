import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";

export async function GET() {
  const publicDest = path.join(process.cwd(), "public", "aman-patel.jpg");

  try {
    if (fs.existsSync(publicDest)) {
      const fileBuffer = fs.readFileSync(publicDest);
      return new NextResponse(fileBuffer, {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }
  } catch (error) {
    console.error("Error reading developer photo:", error?.message || error);
  }

  return new NextResponse("Image not found", { status: 404 });
}
