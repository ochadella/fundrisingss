export default function Pagination({ page, total, size, onPage }: {
    page: number;
    total: number;
    size: number;
    onPage: (p: number) => void;
}) {
    const pages = Math.max(1, Math.ceil(total / size));
    return <div className="pagination">
        <span>{total} hasil · Halaman {page + 1} dari {pages}</span>
        <button className="secondary" disabled={page === 0} onClick={() => onPage(page - 1)}>‹ Sebelumnya</button>
        <button className="secondary" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>Berikutnya ›</button>
        </div>;
}

