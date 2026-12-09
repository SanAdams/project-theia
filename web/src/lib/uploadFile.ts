// Windows browsers often give .heic/.heif files an empty type, and the backend
// rejects uploads whose content type is not image/*. Label those files from
// their extension; everything else passes through untouched.
export function withImageType(file: File): File {
  if (file.type !== "") return file;
  const match = /\.(heic|heif)$/i.exec(file.name);
  if (!match) return file;
  return new File([file], file.name, {
    type: `image/${match[1].toLowerCase()}`,
    lastModified: file.lastModified,
  });
}
