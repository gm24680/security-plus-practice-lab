"""Synthetic PDF with blank pages and artificial key markers for PDF.js import tests."""
def pdf():
    objects = ['<< /Type /Catalog /Pages 2 0 R >>', '',
               '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    pages = []
    for n in range(1, 394):
        content = ''
        if n == 2:
            content = 'BT /F 12 Tf 40 700 Td (Professor Messer SY0-701 synthetic test) Tj ET'
        if n in [42, 170, 298]:
            letter = {42:'A', 170:'B', 298:'C'}[n]
            for i in range(6, 91):
                content += f'BT /F 6 Tf 40 {790-i*8} Td ({letter}{i}.) Tj 50 0 Td (A) Tj ET\n'
        if 44 <= n <= 133:
            content = f'BT /F 12 Tf 40 700 Td (A{n-43}. Synthetic explanation Objective 1.1) Tj ET'
        objects.append(f'<< /Length {len(content)} >>\nstream\n{content}\nendstream')
        objects.append('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 800] '
                       '/Resources << /Font << /F 3 0 R >> >> /Contents %d 0 R >>' % len(objects))
        pages.append(f'{len(objects)} 0 R')
    objects[1] = '<< /Type /Pages /Count 393 /Kids ['+' '.join(pages)+'] >>'
    result = '%PDF-1.7\n'
    offsets = []
    for i, obj in enumerate(objects, 1):
        offsets.append(f'{len(result):010} 00000 n \n')
        result += f'{i} 0 obj\n{obj}\nendobj\n'
    xref = len(result)
    result += f'xref\n0 {len(objects)+1}\n0000000000 65535 f \n'+''.join(offsets)
    return (result+f'trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF').encode()
