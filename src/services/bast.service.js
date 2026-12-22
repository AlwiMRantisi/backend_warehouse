import PDFDocument from 'pdfkit';

const PAGE_MARGIN = 40;
const SIGNATURE_PATTERN = /^data:image\/(png|jpe?g);base64,/i;

const formatDate = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
};

const displayName = (user) =>
    user?.profile?.nama || user?.username || '-';

const displayPicName = (user) =>
    user?.profile?.picName || user?.profile?.nama || user?.username || '-';

const splitSn = (value) =>
    String(value ?? '').split(',').map((s) => s.trim()).filter(Boolean);

const toImageBuffer = (dataUrl) => {
    if (typeof dataUrl !== 'string' || !SIGNATURE_PATTERN.test(dataUrl)) return null;
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    if (!base64) return null;
    try {
        const buffer = Buffer.from(base64, 'base64');
        return buffer.length > 0 ? buffer : null;
    } catch {
        return null;
    }
};

const collectSerialNumbers = (request) => {
    const result = new Map();
    const scanItems = request.peminjaman?.donorScan?.items;
    if (Array.isArray(scanItems)) {
        for (const scan of scanItems) {
            const serials = splitSn(scan.donorSerialNumber);
            if (serials.length > 0 && scan.id !== undefined && scan.id !== null) {
                result.set(String(scan.id), serials);
            }
        }
    }
    if (result.size === 0 && Array.isArray(request.allocations)) {
        for (const alloc of request.allocations) {
            const serials = splitSn(alloc.serialNumber);
            if (serials.length > 0) {
                const key = alloc.materialNumber || alloc.materialName;
                result.set(String(key), serials);
            }
        }
    }
    return result;
};

const drawSignatureBlock = (doc, x, y, width, label, name, signatureDataUrl, showSignature) => {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000000').text(label, x, y, { width, align: 'center' });
    const imageBuffer = showSignature ? toImageBuffer(signatureDataUrl) : null;
    const boxY = y + 16;
    if (imageBuffer) {
        try {
            doc.image(imageBuffer, x + (width - 110) / 2, boxY, { fit: [110, 48], align: 'center', valign: 'center' });
        } catch {
            // abaikan gambar rusak
        }
    }
    doc.moveTo(x + 10, boxY + 54).lineTo(x + width - 10, boxY + 54).strokeColor('#333333').lineWidth(0.6).stroke();
    doc.font('Helvetica').fontSize(9).fillColor('#000000').text(name || '(................................)', x, boxY + 58, { width, align: 'center' });
};

export const buildBastPdf = (request, mode = 'draft') => new Promise((resolve, reject) => {
    try {
        const doc = new PDFDocument({ size: 'A4', margin: PAGE_MARGIN, compress: false });
        const chunks = [];
        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        const isSigned = mode === 'signed';
        const contentWidth = doc.page.width - PAGE_MARGIN * 2;
        let y = PAGE_MARGIN;

        doc.font('Helvetica-Bold').fontSize(14).fillColor('#000000')
            .text('BERITA ACARA SERAH TERIMA BARANG', { width: contentWidth, align: 'center' });
        y = doc.y + 2;
        doc.font('Helvetica').fontSize(9)
            .text(`Status Dokumen: ${isSigned ? 'Final (Ditandatangani)' : 'Draft'}`, { width: contentWidth, align: 'center' });
        y = doc.y + 14;

        const metaRows = [
            ['Nomor Permintaan', request.requestNumber || '-'],
            ['Tanggal Permintaan', formatDate(request.requestedAt || request.createdAt)],
            ['Status', request.status || '-'],
            ['Mitra Pemberi', displayName(request.provider)],
            ['Mitra Peminta / Penerima', displayName(request.requester)],
        ];
        doc.fontSize(9);
        for (const [label, value] of metaRows) {
            doc.font('Helvetica-Bold').text(`${label}`, PAGE_MARGIN, y, { width: 150 });
            doc.font('Helvetica').text(`: ${value}`, PAGE_MARGIN + 155, y, { width: contentWidth - 155 });
            y += 15;
        }
        if (request.notes) {
            doc.font('Helvetica-Bold').text('Catatan', PAGE_MARGIN, y, { width: 150 });
            doc.font('Helvetica').text(`: ${request.notes}`, PAGE_MARGIN + 155, y, { width: contentWidth - 155 });
            y = doc.y + 6;
        }
        y += 10;

        const columns = [
            { label: 'No', width: 26 },
            { label: 'Kategori', width: 105 },
            { label: 'Merek', width: 95 },
            { label: 'Model', width: 75 },
            { label: 'Qty', width: 40 },
            { label: 'Satuan', width: 45 },
            { label: 'Serial Number', width: contentWidth - 26 - 105 - 95 - 75 - 40 - 45 },
        ];

        const ensureSpace = (needed) => {
            if (y + needed > doc.page.height - PAGE_MARGIN - 20) {
                doc.addPage();
                y = PAGE_MARGIN;
            }
        };

        const drawTableHeader = () => {
            const rowHeight = 20;
            doc.rect(PAGE_MARGIN, y, contentWidth, rowHeight).fill('#eeeeee');
            let x = PAGE_MARGIN;
            doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8.5);
            for (const col of columns) {
                doc.text(col.label, x + 4, y + 6, { width: col.width - 8, align: col.label === 'No' || col.label === 'Qty' ? 'center' : 'left' });
                x += col.width;
            }
            y += rowHeight;
        };

        ensureSpace(30);
        drawTableHeader();

        const serialMap = collectSerialNumbers(request);
        const items = Array.isArray(request.requestItems) ? request.requestItems : [];

        if (items.length === 0) {
            doc.font('Helvetica-Oblique').fontSize(9).text('Tidak ada item pada permintaan ini.', PAGE_MARGIN + 4, y + 6);
            y += 22;
        }

        items.forEach((item, index) => {
            const serials = serialMap.get(String(item.id)) || [];
            const serialText = serials.length > 0 ? serials.join(', ') : '-';
            const values = [
                String(index + 1),
                item.category?.nama || '-',
                item.brand?.nama || '-',
                item.model || '-',
                String(item.quantity ?? 1),
                item.unit || 'unit',
                serialText,
            ];

            const rowHeight = Math.max(20, Math.ceil(serialText.length / 45) * 11 + 10);
            ensureSpace(rowHeight + 4);
            if (y === PAGE_MARGIN) drawTableHeader();

            let x = PAGE_MARGIN;
            doc.font('Helvetica').fontSize(8.5).fillColor('#000000');
            values.forEach((value, i) => {
                const col = columns[i];
                doc.text(value, x + 4, y + 5, {
                    width: col.width - 8,
                    align: col.label === 'No' || col.label === 'Qty' ? 'center' : 'left',
                });
                x += col.width;
            });
            doc.moveTo(PAGE_MARGIN, y + rowHeight).lineTo(PAGE_MARGIN + contentWidth, y + rowHeight)
                .strokeColor('#bbbbbb').lineWidth(0.5).stroke();
            y += rowHeight;
        });

        y += 24;
        ensureSpace(160);

        doc.font('Helvetica').fontSize(9).fillColor('#000000')
            .text('Dengan ini menyatakan bahwa barang-barang tersebut di atas telah diserahkan dan diterima dalam keadaan baik.', PAGE_MARGIN, y, { width: contentWidth });
        y = doc.y + 26;

        const deliveryDocument = request.deliveryDocument || {};
        const kpName = request.provider?.profile?.picName || displayName(request.provider);
        const picName = request.requester?.profile?.picName || displayName(request.requester);
        const columnWidth = contentWidth / 2;

        drawSignatureBlock(
            doc,
            PAGE_MARGIN,
            y,
            columnWidth,
            'Penanggung Jawab (KP / Mitra Pemberi)',
            kpName,
            request.provider?.profile?.picSignatureUrl,
            isSigned && !!deliveryDocument.kpSignedById
        );
        drawSignatureBlock(
            doc,
            PAGE_MARGIN + columnWidth,
            y,
            columnWidth,
            'PIC Mitra Penerima',
            picName,
            request.requester?.profile?.picSignatureUrl,
            isSigned && !!deliveryDocument.picSignedById
        );

        doc.end();
    } catch (error) {
        reject(error);
    }
});
