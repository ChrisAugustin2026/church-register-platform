"use client";

import { useState } from "react";
import { previewRecords } from "@/lib/mock-data";

export type PreviewBoundary = {
  top: number;
  height: number;
  left: number;
  width: number;
};

export type DynamicPreviewRecord = PreviewBoundary & {
  recordNumber: number;
};

type ReviewerPreviewProps = {
  compact?: boolean;
  headerBoundary?: PreviewBoundary;
  records?: DynamicPreviewRecord[];
  sourceImageSrc?: string;
};

type ImageSize = {
  width: number;
  height: number;
};

function DynamicCrop({ alt, boundary, className, sourceImageSrc = "/assets/sample-marriage-register.jpg" }: {
  alt: string;
  boundary: PreviewBoundary;
  className: string;
  sourceImageSrc?: string;
}) {
  const [imageSize, setImageSize] = useState<ImageSize>({ width: 4160, height: 2336 });
  const sourceAspectRatio = imageSize.width / imageSize.height;
  const cropAspectRatio = (boundary.width / boundary.height) * sourceAspectRatio;

  return (
    <div className={`crop dynamic-crop ${className}`} style={{ aspectRatio: cropAspectRatio }}>
      <img
        alt={alt}
        src={sourceImageSrc}
        onLoad={(event) => {
          const image = event.currentTarget;
          if (image.naturalWidth && image.naturalHeight) {
            setImageSize({ width: image.naturalWidth, height: image.naturalHeight });
          }
        }}
        style={{
          left: `${-(boundary.left / boundary.width) * 100}%`,
          top: `${-(boundary.top / boundary.height) * 100}%`,
          width: `${(100 / boundary.width) * 100}%`
        }}
      />
    </div>
  );
}

export function ReviewerPreview({ compact = false, headerBoundary, records, sourceImageSrc }: ReviewerPreviewProps) {
  if (headerBoundary && records?.length) {
    const dynamicRecords = compact ? records.slice(0, 1) : records;

    return (
      <div className={compact ? "aligned-preview" : "preview-list"}>
        {dynamicRecords.map((record) => (
          <article className={compact ? undefined : "reviewer-preview-item"} key={record.recordNumber}>
            {!compact && <h3>Record {record.recordNumber}</h3>}
            <DynamicCrop
              alt={`Header crop for record ${record.recordNumber}`}
              boundary={headerBoundary}
              className="crop--header"
              sourceImageSrc={sourceImageSrc}
            />
            <DynamicCrop
              alt={`Record ${record.recordNumber} crop`}
              boundary={record}
              className="crop--record"
              sourceImageSrc={sourceImageSrc}
            />
          </article>
        ))}
      </div>
    );
  }

  const staticRecords = compact ? previewRecords.slice(0, 1) : previewRecords;

  return (
    <div className={compact ? "aligned-preview" : "preview-list"}>
      {staticRecords.map((record) => (
        <article className={compact ? undefined : "reviewer-preview-item"} key={record.recordNumber}>
          {!compact && <h3>Record {record.recordNumber}</h3>}
          <img className="crop crop--header" src={record.headerSrc} alt={`Header crop for record ${record.recordNumber}`} />
          <img className="crop crop--record" src={record.recordSrc} alt={`Record ${record.recordNumber} crop`} />
        </article>
      ))}
    </div>
  );
}
