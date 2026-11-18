import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const createUploader = (subDir: string, fieldName: string = 'file', isMultiple: boolean = false) => {
  const uploadsDir = path.join(__dirname, '../../uploads', subDir);
  
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      // If we have an ID in params, create a subfolder for it
      const id = req.params.id || req.params.projectId;
      const targetDir = id ? path.join(uploadsDir, id as string) : uploadsDir;
      
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      cb(null, targetDir);
    },
    filename: (req, file, cb) => {
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      cb(null, uniqueSuffix + path.extname(file.originalname));
    },
  });

  const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB default
    fileFilter: (req, file, cb) => {
      const allowedTypes = /pdf|doc|docx|xls|xlsx|png|jpg|jpeg/;
      const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
      const mimetype = allowedTypes.test(file.mimetype);
      if (extname && mimetype) {
        return cb(null, true);
      }
      cb(new Error('Only documents and images are allowed'));
    },
  });

  return isMultiple ? upload.array(fieldName) : upload.single(fieldName);
};
