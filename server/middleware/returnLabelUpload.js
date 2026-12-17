import multer from "multer";

const allowedMimeTypes = new Set([
    "application/pdf",
    "image/jpeg",
    "image/png",
]);

export const uploadReturnLabelFile = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
    },
    fileFilter: (req, file, callback) => {
        if (!allowedMimeTypes.has(file.mimetype)) {
            const error = new Error("Only PDF, JPG, and PNG return labels are allowed.");
            error.status = 400;
            return callback(error);
        }

        return callback(null, true);
    },
});
