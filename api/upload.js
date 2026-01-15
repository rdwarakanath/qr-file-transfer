import { createClient } from "@supabase/supabase-js";
import formidable from "formidable";
import fs from "fs";

export const config = {
  api: {
    bodyParser: false,
  },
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

      // Handle array or single file (Vercel vs local)
      const uploadedFile = Array.isArray(files.file)
        ? files.file[0]
        : files.file;

      if (!uploadedFile) {
        return res.status(400).json({ error: "No file received" });
      }

      const filePath = uploadedFile.filepath || uploadedFile.path;
      const fileData = fs.readFileSync(filePath);

      const fileName = `${Date.now()}_${uploadedFile.originalFilename}`;

      // Upload to Supabase
      const { error: uploadError } = await supabase.storage
        .from("Fileshare")
        .upload(fileName, fileData, {
          contentType: uploadedFile.mimetype,
        });

      if (uploadError) {
        console.error("Supabase upload error:", uploadError);
        return res.status(500).json({ error: "Upload failed" });
      }

      // Return landing page link instead of raw file URL
      const baseUrl = process.env.BASE_URL || "http://localhost:3000";
      const downloadPageUrl = `${baseUrl}/download.html?path=${encodeURIComponent(fileName)}`;

      return res.status(200).json({
        message: "Upload successful",
        download_url: downloadPageUrl,
      });

    } catch (e) {
      console.error("Server error:", e);
      return res.status(500).json({ error: "Server error" });
    }
  });
}
