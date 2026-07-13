interface Window {
  showSaveFilePicker(options?: object): Promise<FileSystemFileHandle>;
}

declare function showSaveFilePicker(
  options?: object,
): Promise<FileSystemFileHandle>;

interface FileSystemHandle {
  queryPermission(descriptor?: {
    mode?: "read" | "readwrite";
  }): Promise<PermissionState>;
  requestPermission(descriptor?: {
    mode?: "read" | "readwrite";
  }): Promise<PermissionState>;
}
