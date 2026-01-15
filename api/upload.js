import { createClient } from "@supabase/supabase-js";
import formidable from "formidable";
import fs from "fs";

export const config = {
  api: { bodyParser: false },
};

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const form = formidable({ multiples: false });

  form.parse(req, async (err, fields, files) => {
    try {
      if (err) {
        console.error("Form parse error:", err);
        return res.status(400).json({ error: "File upload failed" });
      }

      const uploadedFile = Array.isArray(files.file)
        ? files.file[0]
        : files.file;

      if (!uploadedFile) {
        return res.status(400).json({ error: "No file received" });
      }

      const filePath = uploadedFile.filepath || uploadedFile.path;
      const fileData = fs.readFileSync(filePath);

      const fileName = `${Date.now()}_${uploadedFile.originalFilename}`;

      const { error: uploadError } = await supabase.storage
        .from("Fileshare")
        .upload(fileName, fileData, {
          contentType: uploadedFile.mimetype,
        });

      if (uploadError) {
        console.error("Supabase upload error:", uploadError);
        return res.status(500).json({ error: "Upload failed" });
      }

      // 🔥 CREATE LANDING PAGE URL
      const baseUrl =
        process.env.BASE_URL || `https://${req.headers.host}`;

      const landingUrl = `${baseUrl}/download.html?path=${encodeURIComponent(
        fileName
      )}`;

      return res.status(200).json({
        message: "Upload successful",
        landing_url: landingUrl,
      });

    } catch (e) {
      console.error("Server error:", e);
      return res.status(500).json({ error: "Server error" });
    }
  });
}
