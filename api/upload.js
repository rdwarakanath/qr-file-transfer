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

      // ✅ FIX: handle array format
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

      const { data, error: urlError } = await supabase.storage
        .from("Fileshare")
        .createSignedUrl(fileName, 600);

      if (urlError) {
        console.error("Signed URL error:", urlError);
        return res.status(500).json({ error: "Could not create download link" });
      }

      return res.status(200).json({
        message: "Upload successful",
        download_url: data.signedUrl,
      });

    } catch (e) {
      console.error("Server error:", e);
      return res.status(500).json({ error: "Server error" });
    }
  });
}
