const carnetExports = (() => {
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const packageRel = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const xml = value => String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const columns = index => index < 26 ? String.fromCharCode(65 + index) : columns(Math.floor(index / 26) - 1) + columns(index % 26);
  const numeric = (value, ref) => `<c r="${ref}"><v>${value}</v></c>`;
  const cell = (value, ref) => typeof value === 'number' && Number.isFinite(value)
    ? numeric(value,ref)
    : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(value ?? '')}</t></is></c>`;
  function workbook(sheets) {
    const zip = new JSZip();
    const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
    zip.file('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="${mime}.worksheet+xml"/>`).join('')}</Types>`);
    zip.file('_rels/.rels', `<Relationships xmlns="${packageRel}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
    zip.file('xl/workbook.xml', `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map(([name],i)=>`<sheet name="${xml(name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`);
    zip.file('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${packageRel}">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}</Relationships>`);
    sheets.forEach(([,rows],i) => {
      const data = rows.map((row,r)=>`<row r="${r+1}">${row.map((value,c)=>cell(value,columns(c)+(r+1))).join('')}</row>`).join('');
      const widths = Array.from({length:Math.max(...rows.slice(0,1).map(row=>row.length),1)},(_,col)=>{
        const width = rows.reduce((max,row)=>Math.max(max,Math.min(52,String(row[col] ?? '').length + 2)),14);
        return `<col min="${col+1}" max="${col+1}" width="${width}" customWidth="1"/>`;
      }).join('');
      zip.file(`xl/worksheets/sheet${i+1}.xml`, `<worksheet xmlns="${ns}"><cols>${widths}</cols><sheetData>${data}</sheetData></worksheet>`);
    });
    return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
  }
  function download(data, type, filename) {
    const url = URL.createObjectURL(new Blob([data],{type}));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  // La validation vit dans validate.js (partagée avec l'API) et est exposée par sync.js.
  function readBackup(text) {
    if (!window.carnetValidate) throw new Error('Validation indisponible : ouvre le carnet via le serveur.');
    return window.carnetValidate.readBackup(text);
  }
  return {workbook,download,readBackup};
})();
