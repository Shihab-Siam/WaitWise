import { v2 as cloudinary } from "cloudinary";
import type { Request, Response, NextFunction } from "express";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export async function uploadImage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    // Upload to Cloudinary using the buffer from multer
    cloudinary.uploader.upload_stream(
      { folder: "waitwise_profiles" },
      (error, result) => {
        if (error) return next(error);
        res.json({ url: result?.secure_url });
      }
    ).end(req.file.buffer);
  } catch (err) {
    next(err);
  }
}
