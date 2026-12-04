import path from "path";
import { InputProductImg } from "../types";
import { S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

const uploadImage = async (item: InputProductImg, name: string, folder: string = "") => {
  const file = await item.img;
  const { createReadStream, filename, mimetype } = await file;
  const uploadUrl =
    folder + name + "-" + Date.now() + Math.floor(Math.random() * 1000) + path.extname(filename);

  const config = {
    region: process.env.AWS_REGION as string,
    accessKeyId: process.env.AWS_ACCESS_KEY_ID as string,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY as string,
  };

  try {
    const aws_client = new S3Client(config);
    const input = {
      ContentType: mimetype,
      Bucket: process.env.AWS_BUCKET as string,
      Key: uploadUrl,
      Body: createReadStream(),
    };
    const upload = new Upload({
      client: aws_client,
      params: input,
    });

    const data = await upload.done();

    if (data) {
      const url = `https://${process.env.AWS_BUCKET}.s3.amazonaws.com/${uploadUrl}`;

      const uploadedImage = {
        url,
      };
      return uploadedImage;
    }
  } catch (error) {
    console.error("Error uploading file:", error);
    throw error;
  }
};

export default uploadImage;
