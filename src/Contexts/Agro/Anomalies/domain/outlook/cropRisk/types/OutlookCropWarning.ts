export const OutlookCropWarning = {
  greenhouse: 'greenhouse'
} as const;

export type OutlookCropWarning =
  (typeof OutlookCropWarning)[keyof typeof OutlookCropWarning];
