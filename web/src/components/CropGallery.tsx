import { useEffect, useRef, useState } from "react";
import { resolveAssetUrl } from "../lib/api.ts";

type Props = { productName: string; cropUrls: string[]; onClose(): void };

function CropImage({ url }: { url: string }) {
  // Presigned URLs expire; a refresh long after the scan shows a placeholder.
  const [failed, setFailed] = useState(false);
  if (failed) return <div className="gallery-expired">Image expired</div>;
  return <img src={resolveAssetUrl(url)} alt="" onError={() => setFailed(true)} />;
}

export default function CropGallery({ productName, cropUrls, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="gallery"
      onClose={onClose} // fires on Escape and on d.close()
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close(); // backdrop
      }}
    >
      <div className="gallery-header">
        <div>
          <span className="gallery-title">{productName}</span>
          {cropUrls.length > 1 && (
            <span className="gallery-count">
              {index + 1} / {cropUrls.length}
            </span>
          )}
        </div>
        <button
          className="gallery-close"
          onClick={() => dialog.current?.close()}
          aria-label="Close"
        >
          ×
        </button>
      </div>
      <div
        className="gallery-strip"
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {cropUrls.map((url, i) => (
          <div className="gallery-slide" key={`${i}-${url}`}>
            <CropImage url={url} />
          </div>
        ))}
      </div>
    </dialog>
  );
}
