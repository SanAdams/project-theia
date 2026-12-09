import { useRef, useState } from "react";
import type { InventoryItem } from "../types.ts";
import { resolveAssetUrl } from "../lib/api.ts";
import CropGallery from "../components/CropGallery.tsx";

type Props = { items: InventoryItem[]; total: number };

const PAGE_SIZE = 10;

function BarcodeImage({ url }: { url: string }) {
  // Presigned URLs expire; after a refresh long after the scan, show "—".
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="muted">—</span>;
  return (
    <img
      className="barcode"
      src={resolveAssetUrl(url)}
      alt="Barcode"
      onError={() => setFailed(true)}
    />
  );
}

export default function ResultsScreen({ items, total }: Props) {
  const [page, setPage] = useState(0);
  const [galleryItem, setGalleryItem] = useState<InventoryItem | null>(null);
  const tableWrap = useRef<HTMLDivElement>(null);

  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const pageItems = items.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const goToPage = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), pageCount - 1);
    if (clamped === page) return;
    setPage(clamped);
    tableWrap.current?.scrollTo({ top: 0 });
  };

  return (
    <div className="results">
      <div className="summary">
        <div className="summary-label">Total Boxes Detected</div>
        <div className="summary-count">{total}</div>
      </div>

      <div className="table-wrap" ref={tableWrap}>
        <table>
          <thead>
            <tr>
              <th className="col-rank">#</th>
              <th>Product</th>
              <th className="col-barcode">Barcode</th>
              <th className="col-count">Count</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((item, i) => {
              const product = (
                <>
                  <div className="product-name">{item.name}</div>
                  <div className="product-cic">{item.cic_code}</div>
                </>
              );
              return (
                <tr key={`${item.cic_code}-${page * PAGE_SIZE + i}`}>
                  <td className="col-rank muted">{page * PAGE_SIZE + i + 1}</td>
                  <td>
                    {item.crop_image_urls.length > 0 ? (
                      <button className="product-link" onClick={() => setGalleryItem(item)}>
                        {product}
                      </button>
                    ) : (
                      product
                    )}
                  </td>
                  <td className="col-barcode">
                    {item.barcode_image_url ? (
                      <BarcodeImage url={item.barcode_image_url} />
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="col-count">{item.count}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="pagination">
          <button
            onClick={() => goToPage(page - 1)}
            disabled={page === 0}
            aria-label="Previous page"
          >
            ‹
          </button>
          <span>
            Page {page + 1} of {pageCount}
          </span>
          <button
            onClick={() => goToPage(page + 1)}
            disabled={page === pageCount - 1}
            aria-label="Next page"
          >
            ›
          </button>
        </div>
      )}

      <button className="btn btn-primary btn-last" onClick={() => history.back()}>
        Scan Another
      </button>

      {galleryItem && (
        <CropGallery
          productName={galleryItem.name}
          cropUrls={galleryItem.crop_image_urls}
          onClose={() => setGalleryItem(null)}
        />
      )}
    </div>
  );
}
