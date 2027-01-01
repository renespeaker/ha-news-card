/* ha-news-card – erzeugt aus src/, nicht von Hand ändern */
(() => {
const qrcode = (() => {
// QR-Code-Erzeuger, unverändert aus qrcode-generator 2.0.4 (npm), MIT-Lizenz.
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

//---------------------------------------------------------------------
// qrcode
//---------------------------------------------------------------------

/**
 * qrcode
 * @param typeNumber 1 to 40
 * @param errorCorrectionLevel 'L','M','Q','H'
 */
const qrcode = function(typeNumber, errorCorrectionLevel) {

  const PAD0 = 0xEC;
  const PAD1 = 0x11;

  let _typeNumber = typeNumber;
  const _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
  let _modules = null;
  let _moduleCount = 0;
  let _dataCache = null;
  const _dataList = [];

  const _this = {};

  const makeImpl = function(test, maskPattern) {

    _moduleCount = _typeNumber * 4 + 17;
    _modules = function(moduleCount) {
      const modules = new Array(moduleCount);
      for (let row = 0; row < moduleCount; row += 1) {
        modules[row] = new Array(moduleCount);
        for (let col = 0; col < moduleCount; col += 1) {
          modules[row][col] = null;
        }
      }
      return modules;
    }(_moduleCount);

    setupPositionProbePattern(0, 0);
    setupPositionProbePattern(_moduleCount - 7, 0);
    setupPositionProbePattern(0, _moduleCount - 7);
    setupPositionAdjustPattern();
    setupTimingPattern();
    setupTypeInfo(test, maskPattern);

    if (_typeNumber >= 7) {
      setupTypeNumber(test);
    }

    if (_dataCache == null) {
      _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
    }

    mapData(_dataCache, maskPattern);
  };

  const setupPositionProbePattern = function(row, col) {

    for (let r = -1; r <= 7; r += 1) {

      if (row + r <= -1 || _moduleCount <= row + r) continue;

      for (let c = -1; c <= 7; c += 1) {

        if (col + c <= -1 || _moduleCount <= col + c) continue;

        if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
            || (0 <= c && c <= 6 && (r == 0 || r == 6) )
            || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
          _modules[row + r][col + c] = true;
        } else {
          _modules[row + r][col + c] = false;
        }
      }
    }
  };

  const getBestMaskPattern = function() {

    let minLostPoint = 0;
    let pattern = 0;

    for (let i = 0; i < 8; i += 1) {

      makeImpl(true, i);

      const lostPoint = QRUtil.getLostPoint(_this);

      if (i == 0 || minLostPoint > lostPoint) {
        minLostPoint = lostPoint;
        pattern = i;
      }
    }

    return pattern;
  };

  const setupTimingPattern = function() {

    for (let r = 8; r < _moduleCount - 8; r += 1) {
      if (_modules[r][6] != null) {
        continue;
      }
      _modules[r][6] = (r % 2 == 0);
    }

    for (let c = 8; c < _moduleCount - 8; c += 1) {
      if (_modules[6][c] != null) {
        continue;
      }
      _modules[6][c] = (c % 2 == 0);
    }
  };

  const setupPositionAdjustPattern = function() {

    const pos = QRUtil.getPatternPosition(_typeNumber);

    for (let i = 0; i < pos.length; i += 1) {

      for (let j = 0; j < pos.length; j += 1) {

        const row = pos[i];
        const col = pos[j];

        if (_modules[row][col] != null) {
          continue;
        }

        for (let r = -2; r <= 2; r += 1) {

          for (let c = -2; c <= 2; c += 1) {

            if (r == -2 || r == 2 || c == -2 || c == 2
                || (r == 0 && c == 0) ) {
              _modules[row + r][col + c] = true;
            } else {
              _modules[row + r][col + c] = false;
            }
          }
        }
      }
    }
  };

  const setupTypeNumber = function(test) {

    const bits = QRUtil.getBCHTypeNumber(_typeNumber);

    for (let i = 0; i < 18; i += 1) {
      const mod = (!test && ( (bits >> i) & 1) == 1);
      _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
    }

    for (let i = 0; i < 18; i += 1) {
      const mod = (!test && ( (bits >> i) & 1) == 1);
      _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
    }
  };

  const setupTypeInfo = function(test, maskPattern) {

    const data = (_errorCorrectionLevel << 3) | maskPattern;
    const bits = QRUtil.getBCHTypeInfo(data);

    // vertical
    for (let i = 0; i < 15; i += 1) {

      const mod = (!test && ( (bits >> i) & 1) == 1);

      if (i < 6) {
        _modules[i][8] = mod;
      } else if (i < 8) {
        _modules[i + 1][8] = mod;
      } else {
        _modules[_moduleCount - 15 + i][8] = mod;
      }
    }

    // horizontal
    for (let i = 0; i < 15; i += 1) {

      const mod = (!test && ( (bits >> i) & 1) == 1);

      if (i < 8) {
        _modules[8][_moduleCount - i - 1] = mod;
      } else if (i < 9) {
        _modules[8][15 - i - 1 + 1] = mod;
      } else {
        _modules[8][15 - i - 1] = mod;
      }
    }

    // fixed module
    _modules[_moduleCount - 8][8] = (!test);
  };

  const mapData = function(data, maskPattern) {

    let inc = -1;
    let row = _moduleCount - 1;
    let bitIndex = 7;
    let byteIndex = 0;
    const maskFunc = QRUtil.getMaskFunction(maskPattern);

    for (let col = _moduleCount - 1; col > 0; col -= 2) {

      if (col == 6) col -= 1;

      while (true) {

        for (let c = 0; c < 2; c += 1) {

          if (_modules[row][col - c] == null) {

            let dark = false;

            if (byteIndex < data.length) {
              dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
            }

            const mask = maskFunc(row, col - c);

            if (mask) {
              dark = !dark;
            }

            _modules[row][col - c] = dark;
            bitIndex -= 1;

            if (bitIndex == -1) {
              byteIndex += 1;
              bitIndex = 7;
            }
          }
        }

        row += inc;

        if (row < 0 || _moduleCount <= row) {
          row -= inc;
          inc = -inc;
          break;
        }
      }
    }
  };

  const createBytes = function(buffer, rsBlocks) {

    let offset = 0;

    let maxDcCount = 0;
    let maxEcCount = 0;

    const dcdata = new Array(rsBlocks.length);
    const ecdata = new Array(rsBlocks.length);

    for (let r = 0; r < rsBlocks.length; r += 1) {

      const dcCount = rsBlocks[r].dataCount;
      const ecCount = rsBlocks[r].totalCount - dcCount;

      maxDcCount = Math.max(maxDcCount, dcCount);
      maxEcCount = Math.max(maxEcCount, ecCount);

      dcdata[r] = new Array(dcCount);

      for (let i = 0; i < dcdata[r].length; i += 1) {
        dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
      }
      offset += dcCount;

      const rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
      const rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

      const modPoly = rawPoly.mod(rsPoly);
      ecdata[r] = new Array(rsPoly.getLength() - 1);
      for (let i = 0; i < ecdata[r].length; i += 1) {
        const modIndex = i + modPoly.getLength() - ecdata[r].length;
        ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
      }
    }

    let totalCodeCount = 0;
    for (let i = 0; i < rsBlocks.length; i += 1) {
      totalCodeCount += rsBlocks[i].totalCount;
    }

    const data = new Array(totalCodeCount);
    let index = 0;

    for (let i = 0; i < maxDcCount; i += 1) {
      for (let r = 0; r < rsBlocks.length; r += 1) {
        if (i < dcdata[r].length) {
          data[index] = dcdata[r][i];
          index += 1;
        }
      }
    }

    for (let i = 0; i < maxEcCount; i += 1) {
      for (let r = 0; r < rsBlocks.length; r += 1) {
        if (i < ecdata[r].length) {
          data[index] = ecdata[r][i];
          index += 1;
        }
      }
    }

    return data;
  };

  const createData = function(typeNumber, errorCorrectionLevel, dataList) {

    const rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

    const buffer = qrBitBuffer();

    for (let i = 0; i < dataList.length; i += 1) {
      const data = dataList[i];
      buffer.put(data.getMode(), 4);
      buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
      data.write(buffer);
    }

    // calc num max data.
    let totalDataCount = 0;
    for (let i = 0; i < rsBlocks.length; i += 1) {
      totalDataCount += rsBlocks[i].dataCount;
    }

    if (buffer.getLengthInBits() > totalDataCount * 8) {
      throw 'code length overflow. ('
        + buffer.getLengthInBits()
        + '>'
        + totalDataCount * 8
        + ')';
    }

    // end code
    if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
      buffer.put(0, 4);
    }

    // padding
    while (buffer.getLengthInBits() % 8 != 0) {
      buffer.putBit(false);
    }

    // padding
    while (true) {

      if (buffer.getLengthInBits() >= totalDataCount * 8) {
        break;
      }
      buffer.put(PAD0, 8);

      if (buffer.getLengthInBits() >= totalDataCount * 8) {
        break;
      }
      buffer.put(PAD1, 8);
    }

    return createBytes(buffer, rsBlocks);
  };

  _this.addData = function(data, mode) {

    mode = mode || 'Byte';

    let newData = null;

    switch(mode) {
    case 'Numeric' :
      newData = qrNumber(data);
      break;
    case 'Alphanumeric' :
      newData = qrAlphaNum(data);
      break;
    case 'Byte' :
      newData = qr8BitByte(data);
      break;
    case 'Kanji' :
      newData = qrKanji(data);
      break;
    default :
      throw 'mode:' + mode;
    }

    _dataList.push(newData);
    _dataCache = null;
  };

  _this.isDark = function(row, col) {
    if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
      throw row + ',' + col;
    }
    return _modules[row][col];
  };

  _this.getModuleCount = function() {
    return _moduleCount;
  };

  _this.make = function() {
    if (_typeNumber < 1) {
      let typeNumber = 1;

      for (; typeNumber < 40; typeNumber++) {
        const rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
        const buffer = qrBitBuffer();

        for (let i = 0; i < _dataList.length; i++) {
          const data = _dataList[i];
          buffer.put(data.getMode(), 4);
          buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
          data.write(buffer);
        }

        let totalDataCount = 0;
        for (let i = 0; i < rsBlocks.length; i++) {
          totalDataCount += rsBlocks[i].dataCount;
        }

        if (buffer.getLengthInBits() <= totalDataCount * 8) {
          break;
        }
      }

      _typeNumber = typeNumber;
    }

    makeImpl(false, getBestMaskPattern() );
  };

  _this.createTableTag = function(cellSize, margin) {

    cellSize = cellSize || 2;
    margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

    let qrHtml = '';

    qrHtml += '<table style="';
    qrHtml += ' border-width: 0px; border-style: none;';
    qrHtml += ' border-collapse: collapse;';
    qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
    qrHtml += '">';
    qrHtml += '<tbody>';

    for (let r = 0; r < _this.getModuleCount(); r += 1) {

      qrHtml += '<tr>';

      for (let c = 0; c < _this.getModuleCount(); c += 1) {
        qrHtml += '<td style="';
        qrHtml += ' border-width: 0px; border-style: none;';
        qrHtml += ' border-collapse: collapse;';
        qrHtml += ' padding: 0px; margin: 0px;';
        qrHtml += ' width: ' + cellSize + 'px;';
        qrHtml += ' height: ' + cellSize + 'px;';
        qrHtml += ' background-color: ';
        qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
        qrHtml += ';';
        qrHtml += '"/>';
      }

      qrHtml += '</tr>';
    }

    qrHtml += '</tbody>';
    qrHtml += '</table>';

    return qrHtml;
  };

  _this.createSvgTag = function(cellSize, margin, alt, title) {

    let opts = {};
    if (typeof arguments[0] == 'object') {
      // Called by options.
      opts = arguments[0];
      // overwrite cellSize and margin.
      cellSize = opts.cellSize;
      margin = opts.margin;
      alt = opts.alt;
      title = opts.title;
    }

    cellSize = cellSize || 2;
    margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

    // Compose alt property surrogate
    alt = (typeof alt === 'string') ? {text: alt} : alt || {};
    alt.text = alt.text || null;
    alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

    // Compose title property surrogate
    title = (typeof title === 'string') ? {text: title} : title || {};
    title.text = title.text || null;
    title.id = (title.text) ? title.id || 'qrcode-title' : null;

    const size = _this.getModuleCount() * cellSize + margin * 2;
    let c, mc, r, mr, qrSvg='', rect;

    rect = 'l' + cellSize + ',0 0,' + cellSize +
      ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

    qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
    qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
    qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
    qrSvg += ' preserveAspectRatio="xMinYMin meet"';
    qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
        escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
    qrSvg += '>';
    qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
        escapeXml(title.text) + '</title>' : '';
    qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
        escapeXml(alt.text) + '</description>' : '';
    qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
    qrSvg += '<path d="';

    for (r = 0; r < _this.getModuleCount(); r += 1) {
      mr = r * cellSize + margin;
      for (c = 0; c < _this.getModuleCount(); c += 1) {
        if (_this.isDark(r, c) ) {
          mc = c*cellSize+margin;
          qrSvg += 'M' + mc + ',' + mr + rect;
        }
      }
    }

    qrSvg += '" stroke="transparent" fill="black"/>';
    qrSvg += '</svg>';

    return qrSvg;
  };

  _this.createDataURL = function(cellSize, margin) {

    cellSize = cellSize || 2;
    margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

    const size = _this.getModuleCount() * cellSize + margin * 2;
    const min = margin;
    const max = size - margin;

    return createDataURL(size, size, function(x, y) {
      if (min <= x && x < max && min <= y && y < max) {
        const c = Math.floor( (x - min) / cellSize);
        const r = Math.floor( (y - min) / cellSize);
        return _this.isDark(r, c)? 0 : 1;
      } else {
        return 1;
      }
    } );
  };

  _this.createImgTag = function(cellSize, margin, alt) {

    cellSize = cellSize || 2;
    margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

    const size = _this.getModuleCount() * cellSize + margin * 2;

    let img = '';
    img += '<img';
    img += '\u0020src="';
    img += _this.createDataURL(cellSize, margin);
    img += '"';
    img += '\u0020width="';
    img += size;
    img += '"';
    img += '\u0020height="';
    img += size;
    img += '"';
    if (alt) {
      img += '\u0020alt="';
      img += escapeXml(alt);
      img += '"';
    }
    img += '/>';

    return img;
  };

  const escapeXml = function(s) {
    let escaped = '';
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charAt(i);
      switch(c) {
      case '<': escaped += '&lt;'; break;
      case '>': escaped += '&gt;'; break;
      case '&': escaped += '&amp;'; break;
      case '"': escaped += '&quot;'; break;
      default : escaped += c; break;
      }
    }
    return escaped;
  };

  const _createHalfASCII = function(margin) {
    const cellSize = 1;
    margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

    const size = _this.getModuleCount() * cellSize + margin * 2;
    const min = margin;
    const max = size - margin;

    let y, x, r1, r2, p;

    const blocks = {
      '██': '█',
      '█ ': '▀',
      ' █': '▄',
      '  ': ' '
    };

    const blocksLastLineNoMargin = {
      '██': '▀',
      '█ ': '▀',
      ' █': ' ',
      '  ': ' '
    };

    let ascii = '';
    for (y = 0; y < size; y += 2) {
      r1 = Math.floor((y - min) / cellSize);
      r2 = Math.floor((y + 1 - min) / cellSize);
      for (x = 0; x < size; x += 1) {
        p = '█';

        if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
          p = ' ';
        }

        if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
          p += ' ';
        }
        else {
          p += '█';
        }

        // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
        ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
      }

      ascii += '\n';
    }

    if (size % 2 && margin > 0) {
      return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
    }

    return ascii.substring(0, ascii.length-1);
  };

  _this.createASCII = function(cellSize, margin) {
    cellSize = cellSize || 1;

    if (cellSize < 2) {
      return _createHalfASCII(margin);
    }

    cellSize -= 1;
    margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

    const size = _this.getModuleCount() * cellSize + margin * 2;
    const min = margin;
    const max = size - margin;

    let y, x, r, p;

    const white = Array(cellSize+1).join('██');
    const black = Array(cellSize+1).join('  ');

    let ascii = '';
    let line = '';
    for (y = 0; y < size; y += 1) {
      r = Math.floor( (y - min) / cellSize);
      line = '';
      for (x = 0; x < size; x += 1) {
        p = 1;

        if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
          p = 0;
        }

        // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
        line += p ? white : black;
      }

      for (r = 0; r < cellSize; r += 1) {
        ascii += line + '\n';
      }
    }

    return ascii.substring(0, ascii.length-1);
  };

  _this.renderTo2dContext = function(context, cellSize) {
    cellSize = cellSize || 2;
    const length = _this.getModuleCount();
    for (let row = 0; row < length; row++) {
      for (let col = 0; col < length; col++) {
        context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
        context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
      }
    }
  }

  return _this;
};

//---------------------------------------------------------------------
// qrcode.stringToBytes
//---------------------------------------------------------------------

qrcode.stringToBytes = function(s) {
  const bytes = [];
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    bytes.push(c & 0xff);
  }
  return bytes;
};

//---------------------------------------------------------------------
// qrcode.createStringToBytes
//---------------------------------------------------------------------

/**
 * @param unicodeData base64 string of byte array.
 * [16bit Unicode],[16bit Bytes], ...
 * @param numChars
 */
qrcode.createStringToBytes = function(unicodeData, numChars) {

  // create conversion map.

  const unicodeMap = function() {

    const bin = base64DecodeInputStream(unicodeData);
    const read = function() {
      const b = bin.read();
      if (b == -1) throw 'eof';
      return b;
    };

    let count = 0;
    const unicodeMap = {};
    while (true) {
      const b0 = bin.read();
      if (b0 == -1) break;
      const b1 = read();
      const b2 = read();
      const b3 = read();
      const k = String.fromCharCode( (b0 << 8) | b1);
      const v = (b2 << 8) | b3;
      unicodeMap[k] = v;
      count += 1;
    }
    if (count != numChars) {
      throw count + ' != ' + numChars;
    }

    return unicodeMap;
  }();

  const unknownChar = '?'.charCodeAt(0);

  return function(s) {
    const bytes = [];
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charCodeAt(i);
      if (c < 128) {
        bytes.push(c);
      } else {
        const b = unicodeMap[s.charAt(i)];
        if (typeof b == 'number') {
          if ( (b & 0xff) == b) {
            // 1byte
            bytes.push(b);
          } else {
            // 2bytes
            bytes.push(b >>> 8);
            bytes.push(b & 0xff);
          }
        } else {
          bytes.push(unknownChar);
        }
      }
    }
    return bytes;
  };
};

//---------------------------------------------------------------------
// QRMode
//---------------------------------------------------------------------

const QRMode = {
  MODE_NUMBER :    1 << 0,
  MODE_ALPHA_NUM : 1 << 1,
  MODE_8BIT_BYTE : 1 << 2,
  MODE_KANJI :     1 << 3
};

//---------------------------------------------------------------------
// QRErrorCorrectionLevel
//---------------------------------------------------------------------

const QRErrorCorrectionLevel = {
  L : 1,
  M : 0,
  Q : 3,
  H : 2
};

//---------------------------------------------------------------------
// QRMaskPattern
//---------------------------------------------------------------------

const QRMaskPattern = {
  PATTERN000 : 0,
  PATTERN001 : 1,
  PATTERN010 : 2,
  PATTERN011 : 3,
  PATTERN100 : 4,
  PATTERN101 : 5,
  PATTERN110 : 6,
  PATTERN111 : 7
};

//---------------------------------------------------------------------
// QRUtil
//---------------------------------------------------------------------

const QRUtil = function() {

  const PATTERN_POSITION_TABLE = [
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90],
    [6, 28, 50, 72, 94],
    [6, 26, 50, 74, 98],
    [6, 30, 54, 78, 102],
    [6, 28, 54, 80, 106],
    [6, 32, 58, 84, 110],
    [6, 30, 58, 86, 114],
    [6, 34, 62, 90, 118],
    [6, 26, 50, 74, 98, 122],
    [6, 30, 54, 78, 102, 126],
    [6, 26, 52, 78, 104, 130],
    [6, 30, 56, 82, 108, 134],
    [6, 34, 60, 86, 112, 138],
    [6, 30, 58, 86, 114, 142],
    [6, 34, 62, 90, 118, 146],
    [6, 30, 54, 78, 102, 126, 150],
    [6, 24, 50, 76, 102, 128, 154],
    [6, 28, 54, 80, 106, 132, 158],
    [6, 32, 58, 84, 110, 136, 162],
    [6, 26, 54, 82, 110, 138, 166],
    [6, 30, 58, 86, 114, 142, 170]
  ];
  const G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
  const G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
  const G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

  const _this = {};

  const getBCHDigit = function(data) {
    let digit = 0;
    while (data != 0) {
      digit += 1;
      data >>>= 1;
    }
    return digit;
  };

  _this.getBCHTypeInfo = function(data) {
    let d = data << 10;
    while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
      d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
    }
    return ( (data << 10) | d) ^ G15_MASK;
  };

  _this.getBCHTypeNumber = function(data) {
    let d = data << 12;
    while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
      d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
    }
    return (data << 12) | d;
  };

  _this.getPatternPosition = function(typeNumber) {
    return PATTERN_POSITION_TABLE[typeNumber - 1];
  };

  _this.getMaskFunction = function(maskPattern) {

    switch (maskPattern) {

    case QRMaskPattern.PATTERN000 :
      return function(i, j) { return (i + j) % 2 == 0; };
    case QRMaskPattern.PATTERN001 :
      return function(i, j) { return i % 2 == 0; };
    case QRMaskPattern.PATTERN010 :
      return function(i, j) { return j % 3 == 0; };
    case QRMaskPattern.PATTERN011 :
      return function(i, j) { return (i + j) % 3 == 0; };
    case QRMaskPattern.PATTERN100 :
      return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
    case QRMaskPattern.PATTERN101 :
      return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
    case QRMaskPattern.PATTERN110 :
      return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
    case QRMaskPattern.PATTERN111 :
      return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

    default :
      throw 'bad maskPattern:' + maskPattern;
    }
  };

  _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
    let a = qrPolynomial([1], 0);
    for (let i = 0; i < errorCorrectLength; i += 1) {
      a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
    }
    return a;
  };

  _this.getLengthInBits = function(mode, type) {

    if (1 <= type && type < 10) {

      // 1 - 9

      switch(mode) {
      case QRMode.MODE_NUMBER    : return 10;
      case QRMode.MODE_ALPHA_NUM : return 9;
      case QRMode.MODE_8BIT_BYTE : return 8;
      case QRMode.MODE_KANJI     : return 8;
      default :
        throw 'mode:' + mode;
      }

    } else if (type < 27) {

      // 10 - 26

      switch(mode) {
      case QRMode.MODE_NUMBER    : return 12;
      case QRMode.MODE_ALPHA_NUM : return 11;
      case QRMode.MODE_8BIT_BYTE : return 16;
      case QRMode.MODE_KANJI     : return 10;
      default :
        throw 'mode:' + mode;
      }

    } else if (type < 41) {

      // 27 - 40

      switch(mode) {
      case QRMode.MODE_NUMBER    : return 14;
      case QRMode.MODE_ALPHA_NUM : return 13;
      case QRMode.MODE_8BIT_BYTE : return 16;
      case QRMode.MODE_KANJI     : return 12;
      default :
        throw 'mode:' + mode;
      }

    } else {
      throw 'type:' + type;
    }
  };

  _this.getLostPoint = function(qrcode) {

    const moduleCount = qrcode.getModuleCount();

    let lostPoint = 0;

    // LEVEL1

    for (let row = 0; row < moduleCount; row += 1) {
      for (let col = 0; col < moduleCount; col += 1) {

        let sameCount = 0;
        const dark = qrcode.isDark(row, col);

        for (let r = -1; r <= 1; r += 1) {

          if (row + r < 0 || moduleCount <= row + r) {
            continue;
          }

          for (let c = -1; c <= 1; c += 1) {

            if (col + c < 0 || moduleCount <= col + c) {
              continue;
            }

            if (r == 0 && c == 0) {
              continue;
            }

            if (dark == qrcode.isDark(row + r, col + c) ) {
              sameCount += 1;
            }
          }
        }

        if (sameCount > 5) {
          lostPoint += (3 + sameCount - 5);
        }
      }
    };

    // LEVEL2

    for (let row = 0; row < moduleCount - 1; row += 1) {
      for (let col = 0; col < moduleCount - 1; col += 1) {
        let count = 0;
        if (qrcode.isDark(row, col) ) count += 1;
        if (qrcode.isDark(row + 1, col) ) count += 1;
        if (qrcode.isDark(row, col + 1) ) count += 1;
        if (qrcode.isDark(row + 1, col + 1) ) count += 1;
        if (count == 0 || count == 4) {
          lostPoint += 3;
        }
      }
    }

    // LEVEL3

    for (let row = 0; row < moduleCount; row += 1) {
      for (let col = 0; col < moduleCount - 6; col += 1) {
        if (qrcode.isDark(row, col)
            && !qrcode.isDark(row, col + 1)
            &&  qrcode.isDark(row, col + 2)
            &&  qrcode.isDark(row, col + 3)
            &&  qrcode.isDark(row, col + 4)
            && !qrcode.isDark(row, col + 5)
            &&  qrcode.isDark(row, col + 6) ) {
          lostPoint += 40;
        }
      }
    }

    for (let col = 0; col < moduleCount; col += 1) {
      for (let row = 0; row < moduleCount - 6; row += 1) {
        if (qrcode.isDark(row, col)
            && !qrcode.isDark(row + 1, col)
            &&  qrcode.isDark(row + 2, col)
            &&  qrcode.isDark(row + 3, col)
            &&  qrcode.isDark(row + 4, col)
            && !qrcode.isDark(row + 5, col)
            &&  qrcode.isDark(row + 6, col) ) {
          lostPoint += 40;
        }
      }
    }

    // LEVEL4

    let darkCount = 0;

    for (let col = 0; col < moduleCount; col += 1) {
      for (let row = 0; row < moduleCount; row += 1) {
        if (qrcode.isDark(row, col) ) {
          darkCount += 1;
        }
      }
    }

    const ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
    lostPoint += ratio * 10;

    return lostPoint;
  };

  return _this;
}();

//---------------------------------------------------------------------
// QRMath
//---------------------------------------------------------------------

const QRMath = function() {

  const EXP_TABLE = new Array(256);
  const LOG_TABLE = new Array(256);

  // initialize tables
  for (let i = 0; i < 8; i += 1) {
    EXP_TABLE[i] = 1 << i;
  }
  for (let i = 8; i < 256; i += 1) {
    EXP_TABLE[i] = EXP_TABLE[i - 4]
      ^ EXP_TABLE[i - 5]
      ^ EXP_TABLE[i - 6]
      ^ EXP_TABLE[i - 8];
  }
  for (let i = 0; i < 255; i += 1) {
    LOG_TABLE[EXP_TABLE[i] ] = i;
  }

  const _this = {};

  _this.glog = function(n) {

    if (n < 1) {
      throw 'glog(' + n + ')';
    }

    return LOG_TABLE[n];
  };

  _this.gexp = function(n) {

    while (n < 0) {
      n += 255;
    }

    while (n >= 256) {
      n -= 255;
    }

    return EXP_TABLE[n];
  };

  return _this;
}();

//---------------------------------------------------------------------
// qrPolynomial
//---------------------------------------------------------------------

const qrPolynomial = function(num, shift) {

  if (typeof num.length == 'undefined') {
    throw num.length + '/' + shift;
  }

  const _num = function() {
    let offset = 0;
    while (offset < num.length && num[offset] == 0) {
      offset += 1;
    }
    const _num = new Array(num.length - offset + shift);
    for (let i = 0; i < num.length - offset; i += 1) {
      _num[i] = num[i + offset];
    }
    return _num;
  }();

  const _this = {};

  _this.getAt = function(index) {
    return _num[index];
  };

  _this.getLength = function() {
    return _num.length;
  };

  _this.multiply = function(e) {

    const num = new Array(_this.getLength() + e.getLength() - 1);

    for (let i = 0; i < _this.getLength(); i += 1) {
      for (let j = 0; j < e.getLength(); j += 1) {
        num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
      }
    }

    return qrPolynomial(num, 0);
  };

  _this.mod = function(e) {

    if (_this.getLength() - e.getLength() < 0) {
      return _this;
    }

    const ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

    const num = new Array(_this.getLength() );
    for (let i = 0; i < _this.getLength(); i += 1) {
      num[i] = _this.getAt(i);
    }

    for (let i = 0; i < e.getLength(); i += 1) {
      num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
    }

    // recursive call
    return qrPolynomial(num, 0).mod(e);
  };

  return _this;
};

//---------------------------------------------------------------------
// QRRSBlock
//---------------------------------------------------------------------

const QRRSBlock = function() {

  const RS_BLOCK_TABLE = [

    // L
    // M
    // Q
    // H

    // 1
    [1, 26, 19],
    [1, 26, 16],
    [1, 26, 13],
    [1, 26, 9],

    // 2
    [1, 44, 34],
    [1, 44, 28],
    [1, 44, 22],
    [1, 44, 16],

    // 3
    [1, 70, 55],
    [1, 70, 44],
    [2, 35, 17],
    [2, 35, 13],

    // 4
    [1, 100, 80],
    [2, 50, 32],
    [2, 50, 24],
    [4, 25, 9],

    // 5
    [1, 134, 108],
    [2, 67, 43],
    [2, 33, 15, 2, 34, 16],
    [2, 33, 11, 2, 34, 12],

    // 6
    [2, 86, 68],
    [4, 43, 27],
    [4, 43, 19],
    [4, 43, 15],

    // 7
    [2, 98, 78],
    [4, 49, 31],
    [2, 32, 14, 4, 33, 15],
    [4, 39, 13, 1, 40, 14],

    // 8
    [2, 121, 97],
    [2, 60, 38, 2, 61, 39],
    [4, 40, 18, 2, 41, 19],
    [4, 40, 14, 2, 41, 15],

    // 9
    [2, 146, 116],
    [3, 58, 36, 2, 59, 37],
    [4, 36, 16, 4, 37, 17],
    [4, 36, 12, 4, 37, 13],

    // 10
    [2, 86, 68, 2, 87, 69],
    [4, 69, 43, 1, 70, 44],
    [6, 43, 19, 2, 44, 20],
    [6, 43, 15, 2, 44, 16],

    // 11
    [4, 101, 81],
    [1, 80, 50, 4, 81, 51],
    [4, 50, 22, 4, 51, 23],
    [3, 36, 12, 8, 37, 13],

    // 12
    [2, 116, 92, 2, 117, 93],
    [6, 58, 36, 2, 59, 37],
    [4, 46, 20, 6, 47, 21],
    [7, 42, 14, 4, 43, 15],

    // 13
    [4, 133, 107],
    [8, 59, 37, 1, 60, 38],
    [8, 44, 20, 4, 45, 21],
    [12, 33, 11, 4, 34, 12],

    // 14
    [3, 145, 115, 1, 146, 116],
    [4, 64, 40, 5, 65, 41],
    [11, 36, 16, 5, 37, 17],
    [11, 36, 12, 5, 37, 13],

    // 15
    [5, 109, 87, 1, 110, 88],
    [5, 65, 41, 5, 66, 42],
    [5, 54, 24, 7, 55, 25],
    [11, 36, 12, 7, 37, 13],

    // 16
    [5, 122, 98, 1, 123, 99],
    [7, 73, 45, 3, 74, 46],
    [15, 43, 19, 2, 44, 20],
    [3, 45, 15, 13, 46, 16],

    // 17
    [1, 135, 107, 5, 136, 108],
    [10, 74, 46, 1, 75, 47],
    [1, 50, 22, 15, 51, 23],
    [2, 42, 14, 17, 43, 15],

    // 18
    [5, 150, 120, 1, 151, 121],
    [9, 69, 43, 4, 70, 44],
    [17, 50, 22, 1, 51, 23],
    [2, 42, 14, 19, 43, 15],

    // 19
    [3, 141, 113, 4, 142, 114],
    [3, 70, 44, 11, 71, 45],
    [17, 47, 21, 4, 48, 22],
    [9, 39, 13, 16, 40, 14],

    // 20
    [3, 135, 107, 5, 136, 108],
    [3, 67, 41, 13, 68, 42],
    [15, 54, 24, 5, 55, 25],
    [15, 43, 15, 10, 44, 16],

    // 21
    [4, 144, 116, 4, 145, 117],
    [17, 68, 42],
    [17, 50, 22, 6, 51, 23],
    [19, 46, 16, 6, 47, 17],

    // 22
    [2, 139, 111, 7, 140, 112],
    [17, 74, 46],
    [7, 54, 24, 16, 55, 25],
    [34, 37, 13],

    // 23
    [4, 151, 121, 5, 152, 122],
    [4, 75, 47, 14, 76, 48],
    [11, 54, 24, 14, 55, 25],
    [16, 45, 15, 14, 46, 16],

    // 24
    [6, 147, 117, 4, 148, 118],
    [6, 73, 45, 14, 74, 46],
    [11, 54, 24, 16, 55, 25],
    [30, 46, 16, 2, 47, 17],

    // 25
    [8, 132, 106, 4, 133, 107],
    [8, 75, 47, 13, 76, 48],
    [7, 54, 24, 22, 55, 25],
    [22, 45, 15, 13, 46, 16],

    // 26
    [10, 142, 114, 2, 143, 115],
    [19, 74, 46, 4, 75, 47],
    [28, 50, 22, 6, 51, 23],
    [33, 46, 16, 4, 47, 17],

    // 27
    [8, 152, 122, 4, 153, 123],
    [22, 73, 45, 3, 74, 46],
    [8, 53, 23, 26, 54, 24],
    [12, 45, 15, 28, 46, 16],

    // 28
    [3, 147, 117, 10, 148, 118],
    [3, 73, 45, 23, 74, 46],
    [4, 54, 24, 31, 55, 25],
    [11, 45, 15, 31, 46, 16],

    // 29
    [7, 146, 116, 7, 147, 117],
    [21, 73, 45, 7, 74, 46],
    [1, 53, 23, 37, 54, 24],
    [19, 45, 15, 26, 46, 16],

    // 30
    [5, 145, 115, 10, 146, 116],
    [19, 75, 47, 10, 76, 48],
    [15, 54, 24, 25, 55, 25],
    [23, 45, 15, 25, 46, 16],

    // 31
    [13, 145, 115, 3, 146, 116],
    [2, 74, 46, 29, 75, 47],
    [42, 54, 24, 1, 55, 25],
    [23, 45, 15, 28, 46, 16],

    // 32
    [17, 145, 115],
    [10, 74, 46, 23, 75, 47],
    [10, 54, 24, 35, 55, 25],
    [19, 45, 15, 35, 46, 16],

    // 33
    [17, 145, 115, 1, 146, 116],
    [14, 74, 46, 21, 75, 47],
    [29, 54, 24, 19, 55, 25],
    [11, 45, 15, 46, 46, 16],

    // 34
    [13, 145, 115, 6, 146, 116],
    [14, 74, 46, 23, 75, 47],
    [44, 54, 24, 7, 55, 25],
    [59, 46, 16, 1, 47, 17],

    // 35
    [12, 151, 121, 7, 152, 122],
    [12, 75, 47, 26, 76, 48],
    [39, 54, 24, 14, 55, 25],
    [22, 45, 15, 41, 46, 16],

    // 36
    [6, 151, 121, 14, 152, 122],
    [6, 75, 47, 34, 76, 48],
    [46, 54, 24, 10, 55, 25],
    [2, 45, 15, 64, 46, 16],

    // 37
    [17, 152, 122, 4, 153, 123],
    [29, 74, 46, 14, 75, 47],
    [49, 54, 24, 10, 55, 25],
    [24, 45, 15, 46, 46, 16],

    // 38
    [4, 152, 122, 18, 153, 123],
    [13, 74, 46, 32, 75, 47],
    [48, 54, 24, 14, 55, 25],
    [42, 45, 15, 32, 46, 16],

    // 39
    [20, 147, 117, 4, 148, 118],
    [40, 75, 47, 7, 76, 48],
    [43, 54, 24, 22, 55, 25],
    [10, 45, 15, 67, 46, 16],

    // 40
    [19, 148, 118, 6, 149, 119],
    [18, 75, 47, 31, 76, 48],
    [34, 54, 24, 34, 55, 25],
    [20, 45, 15, 61, 46, 16]
  ];

  const qrRSBlock = function(totalCount, dataCount) {
    const _this = {};
    _this.totalCount = totalCount;
    _this.dataCount = dataCount;
    return _this;
  };

  const _this = {};

  const getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

    switch(errorCorrectionLevel) {
    case QRErrorCorrectionLevel.L :
      return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
    case QRErrorCorrectionLevel.M :
      return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
    case QRErrorCorrectionLevel.Q :
      return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
    case QRErrorCorrectionLevel.H :
      return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
    default :
      return undefined;
    }
  };

  _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

    const rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

    if (typeof rsBlock == 'undefined') {
      throw 'bad rs block @ typeNumber:' + typeNumber +
          '/errorCorrectionLevel:' + errorCorrectionLevel;
    }

    const length = rsBlock.length / 3;

    const list = [];

    for (let i = 0; i < length; i += 1) {

      const count = rsBlock[i * 3 + 0];
      const totalCount = rsBlock[i * 3 + 1];
      const dataCount = rsBlock[i * 3 + 2];

      for (let j = 0; j < count; j += 1) {
        list.push(qrRSBlock(totalCount, dataCount) );
      }
    }

    return list;
  };

  return _this;
}();

//---------------------------------------------------------------------
// qrBitBuffer
//---------------------------------------------------------------------

const qrBitBuffer = function() {

  const _buffer = [];
  let _length = 0;

  const _this = {};

  _this.getBuffer = function() {
    return _buffer;
  };

  _this.getAt = function(index) {
    const bufIndex = Math.floor(index / 8);
    return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
  };

  _this.put = function(num, length) {
    for (let i = 0; i < length; i += 1) {
      _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
    }
  };

  _this.getLengthInBits = function() {
    return _length;
  };

  _this.putBit = function(bit) {

    const bufIndex = Math.floor(_length / 8);
    if (_buffer.length <= bufIndex) {
      _buffer.push(0);
    }

    if (bit) {
      _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
    }

    _length += 1;
  };

  return _this;
};

//---------------------------------------------------------------------
// qrNumber
//---------------------------------------------------------------------

const qrNumber = function(data) {

  const _mode = QRMode.MODE_NUMBER;
  const _data = data;

  const _this = {};

  _this.getMode = function() {
    return _mode;
  };

  _this.getLength = function(buffer) {
    return _data.length;
  };

  _this.write = function(buffer) {

    const data = _data;

    let i = 0;

    while (i + 2 < data.length) {
      buffer.put(strToNum(data.substring(i, i + 3) ), 10);
      i += 3;
    }

    if (i < data.length) {
      if (data.length - i == 1) {
        buffer.put(strToNum(data.substring(i, i + 1) ), 4);
      } else if (data.length - i == 2) {
        buffer.put(strToNum(data.substring(i, i + 2) ), 7);
      }
    }
  };

  const strToNum = function(s) {
    let num = 0;
    for (let i = 0; i < s.length; i += 1) {
      num = num * 10 + chatToNum(s.charAt(i) );
    }
    return num;
  };

  const chatToNum = function(c) {
    if ('0' <= c && c <= '9') {
      return c.charCodeAt(0) - '0'.charCodeAt(0);
    }
    throw 'illegal char :' + c;
  };

  return _this;
};

//---------------------------------------------------------------------
// qrAlphaNum
//---------------------------------------------------------------------

const qrAlphaNum = function(data) {

  const _mode = QRMode.MODE_ALPHA_NUM;
  const _data = data;

  const _this = {};

  _this.getMode = function() {
    return _mode;
  };

  _this.getLength = function(buffer) {
    return _data.length;
  };

  _this.write = function(buffer) {

    const s = _data;

    let i = 0;

    while (i + 1 < s.length) {
      buffer.put(
        getCode(s.charAt(i) ) * 45 +
        getCode(s.charAt(i + 1) ), 11);
      i += 2;
    }

    if (i < s.length) {
      buffer.put(getCode(s.charAt(i) ), 6);
    }
  };

  const getCode = function(c) {

    if ('0' <= c && c <= '9') {
      return c.charCodeAt(0) - '0'.charCodeAt(0);
    } else if ('A' <= c && c <= 'Z') {
      return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
    } else {
      switch (c) {
      case '\u0020' : return 36;
      case '$' : return 37;
      case '%' : return 38;
      case '*' : return 39;
      case '+' : return 40;
      case '-' : return 41;
      case '.' : return 42;
      case '/' : return 43;
      case ':' : return 44;
      default :
        throw 'illegal char :' + c;
      }
    }
  };

  return _this;
};

//---------------------------------------------------------------------
// qr8BitByte
//---------------------------------------------------------------------

const qr8BitByte = function(data) {

  const _mode = QRMode.MODE_8BIT_BYTE;
  const _data = data;
  const _bytes = qrcode.stringToBytes(data);

  const _this = {};

  _this.getMode = function() {
    return _mode;
  };

  _this.getLength = function(buffer) {
    return _bytes.length;
  };

  _this.write = function(buffer) {
    for (let i = 0; i < _bytes.length; i += 1) {
      buffer.put(_bytes[i], 8);
    }
  };

  return _this;
};

//---------------------------------------------------------------------
// qrKanji
//---------------------------------------------------------------------

const qrKanji = function(data) {

  const _mode = QRMode.MODE_KANJI;
  const _data = data;

  const stringToBytes = qrcode.stringToBytes;
  !function(c, code) {
    // self test for sjis support.
    const test = stringToBytes(c);
    if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
      throw 'sjis not supported.';
    }
  }('\u53cb', 0x9746);

  const _bytes = stringToBytes(data);

  const _this = {};

  _this.getMode = function() {
    return _mode;
  };

  _this.getLength = function(buffer) {
    return ~~(_bytes.length / 2);
  };

  _this.write = function(buffer) {

    const data = _bytes;

    let i = 0;

    while (i + 1 < data.length) {

      let c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

      if (0x8140 <= c && c <= 0x9FFC) {
        c -= 0x8140;
      } else if (0xE040 <= c && c <= 0xEBBF) {
        c -= 0xC140;
      } else {
        throw 'illegal char at ' + (i + 1) + '/' + c;
      }

      c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

      buffer.put(c, 13);

      i += 2;
    }

    if (i < data.length) {
      throw 'illegal char at ' + (i + 1);
    }
  };

  return _this;
};

//=====================================================================
// GIF Support etc.
//

//---------------------------------------------------------------------
// byteArrayOutputStream
//---------------------------------------------------------------------

const byteArrayOutputStream = function() {

  const _bytes = [];

  const _this = {};

  _this.writeByte = function(b) {
    _bytes.push(b & 0xff);
  };

  _this.writeShort = function(i) {
    _this.writeByte(i);
    _this.writeByte(i >>> 8);
  };

  _this.writeBytes = function(b, off, len) {
    off = off || 0;
    len = len || b.length;
    for (let i = 0; i < len; i += 1) {
      _this.writeByte(b[i + off]);
    }
  };

  _this.writeString = function(s) {
    for (let i = 0; i < s.length; i += 1) {
      _this.writeByte(s.charCodeAt(i) );
    }
  };

  _this.toByteArray = function() {
    return _bytes;
  };

  _this.toString = function() {
    let s = '';
    s += '[';
    for (let i = 0; i < _bytes.length; i += 1) {
      if (i > 0) {
        s += ',';
      }
      s += _bytes[i];
    }
    s += ']';
    return s;
  };

  return _this;
};

//---------------------------------------------------------------------
// base64EncodeOutputStream
//---------------------------------------------------------------------

const base64EncodeOutputStream = function() {

  let _buffer = 0;
  let _buflen = 0;
  let _length = 0;
  let _base64 = '';

  const _this = {};

  const writeEncoded = function(b) {
    _base64 += String.fromCharCode(encode(b & 0x3f) );
  };

  const encode = function(n) {
    if (n < 0) {
      throw 'n:' + n;
    } else if (n < 26) {
      return 0x41 + n;
    } else if (n < 52) {
      return 0x61 + (n - 26);
    } else if (n < 62) {
      return 0x30 + (n - 52);
    } else if (n == 62) {
      return 0x2b;
    } else if (n == 63) {
      return 0x2f;
    } else {
      throw 'n:' + n;
    }
  };

  _this.writeByte = function(n) {

    _buffer = (_buffer << 8) | (n & 0xff);
    _buflen += 8;
    _length += 1;

    while (_buflen >= 6) {
      writeEncoded(_buffer >>> (_buflen - 6) );
      _buflen -= 6;
    }
  };

  _this.flush = function() {

    if (_buflen > 0) {
      writeEncoded(_buffer << (6 - _buflen) );
      _buffer = 0;
      _buflen = 0;
    }

    if (_length % 3 != 0) {
      // padding
      const padlen = 3 - _length % 3;
      for (let i = 0; i < padlen; i += 1) {
        _base64 += '=';
      }
    }
  };

  _this.toString = function() {
    return _base64;
  };

  return _this;
};

//---------------------------------------------------------------------
// base64DecodeInputStream
//---------------------------------------------------------------------

const base64DecodeInputStream = function(str) {

  const _str = str;
  let _pos = 0;
  let _buffer = 0;
  let _buflen = 0;

  const _this = {};

  _this.read = function() {

    while (_buflen < 8) {

      if (_pos >= _str.length) {
        if (_buflen == 0) {
          return -1;
        }
        throw 'unexpected end of file./' + _buflen;
      }

      const c = _str.charAt(_pos);
      _pos += 1;

      if (c == '=') {
        _buflen = 0;
        return -1;
      } else if (c.match(/^\s$/) ) {
        // ignore if whitespace.
        continue;
      }

      _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
      _buflen += 6;
    }

    const n = (_buffer >>> (_buflen - 8) ) & 0xff;
    _buflen -= 8;
    return n;
  };

  const decode = function(c) {
    if (0x41 <= c && c <= 0x5a) {
      return c - 0x41;
    } else if (0x61 <= c && c <= 0x7a) {
      return c - 0x61 + 26;
    } else if (0x30 <= c && c <= 0x39) {
      return c - 0x30 + 52;
    } else if (c == 0x2b) {
      return 62;
    } else if (c == 0x2f) {
      return 63;
    } else {
      throw 'c:' + c;
    }
  };

  return _this;
};

//---------------------------------------------------------------------
// gifImage (B/W)
//---------------------------------------------------------------------

const gifImage = function(width, height) {

  const _width = width;
  const _height = height;
  const _data = new Array(width * height);

  const _this = {};

  _this.setPixel = function(x, y, pixel) {
    _data[y * _width + x] = pixel;
  };

  _this.write = function(out) {

    //---------------------------------
    // GIF Signature

    out.writeString('GIF87a');

    //---------------------------------
    // Screen Descriptor

    out.writeShort(_width);
    out.writeShort(_height);

    out.writeByte(0x80); // 2bit
    out.writeByte(0);
    out.writeByte(0);

    //---------------------------------
    // Global Color Map

    // black
    out.writeByte(0x00);
    out.writeByte(0x00);
    out.writeByte(0x00);

    // white
    out.writeByte(0xff);
    out.writeByte(0xff);
    out.writeByte(0xff);

    //---------------------------------
    // Image Descriptor

    out.writeString(',');
    out.writeShort(0);
    out.writeShort(0);
    out.writeShort(_width);
    out.writeShort(_height);
    out.writeByte(0);

    //---------------------------------
    // Local Color Map

    //---------------------------------
    // Raster Data

    const lzwMinCodeSize = 2;
    const raster = getLZWRaster(lzwMinCodeSize);

    out.writeByte(lzwMinCodeSize);

    let offset = 0;

    while (raster.length - offset > 255) {
      out.writeByte(255);
      out.writeBytes(raster, offset, 255);
      offset += 255;
    }

    out.writeByte(raster.length - offset);
    out.writeBytes(raster, offset, raster.length - offset);
    out.writeByte(0x00);

    //---------------------------------
    // GIF Terminator
    out.writeString(';');
  };

  const bitOutputStream = function(out) {

    const _out = out;
    let _bitLength = 0;
    let _bitBuffer = 0;

    const _this = {};

    _this.write = function(data, length) {

      if ( (data >>> length) != 0) {
        throw 'length over';
      }

      while (_bitLength + length >= 8) {
        _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
        length -= (8 - _bitLength);
        data >>>= (8 - _bitLength);
        _bitBuffer = 0;
        _bitLength = 0;
      }

      _bitBuffer = (data << _bitLength) | _bitBuffer;
      _bitLength = _bitLength + length;
    };

    _this.flush = function() {
      if (_bitLength > 0) {
        _out.writeByte(_bitBuffer);
      }
    };

    return _this;
  };

  const getLZWRaster = function(lzwMinCodeSize) {

    const clearCode = 1 << lzwMinCodeSize;
    const endCode = (1 << lzwMinCodeSize) + 1;
    let bitLength = lzwMinCodeSize + 1;

    // Setup LZWTable
    const table = lzwTable();

    for (let i = 0; i < clearCode; i += 1) {
      table.add(String.fromCharCode(i) );
    }
    table.add(String.fromCharCode(clearCode) );
    table.add(String.fromCharCode(endCode) );

    const byteOut = byteArrayOutputStream();
    const bitOut = bitOutputStream(byteOut);

    // clear code
    bitOut.write(clearCode, bitLength);

    let dataIndex = 0;

    let s = String.fromCharCode(_data[dataIndex]);
    dataIndex += 1;

    while (dataIndex < _data.length) {

      const c = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      if (table.contains(s + c) ) {

        s = s + c;

      } else {

        bitOut.write(table.indexOf(s), bitLength);

        if (table.size() < 0xfff) {

          if (table.size() == (1 << bitLength) ) {
            bitLength += 1;
          }

          table.add(s + c);
        }

        s = c;
      }
    }

    bitOut.write(table.indexOf(s), bitLength);

    // end code
    bitOut.write(endCode, bitLength);

    bitOut.flush();

    return byteOut.toByteArray();
  };

  const lzwTable = function() {

    const _map = {};
    let _size = 0;

    const _this = {};

    _this.add = function(key) {
      if (_this.contains(key) ) {
        throw 'dup key:' + key;
      }
      _map[key] = _size;
      _size += 1;
    };

    _this.size = function() {
      return _size;
    };

    _this.indexOf = function(key) {
      return _map[key];
    };

    _this.contains = function(key) {
      return typeof _map[key] != 'undefined';
    };

    return _this;
  };

  return _this;
};

const createDataURL = function(width, height, getPixel) {
  const gif = gifImage(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      gif.setPixel(x, y, getPixel(x, y) );
    }
  }

  const b = byteArrayOutputStream();
  gif.write(b);

  const base64 = base64EncodeOutputStream();
  const bytes = b.toByteArray();
  for (let i = 0; i < bytes.length; i += 1) {
    base64.writeByte(bytes[i]);
  }
  base64.flush();

  return 'data:image/gif;base64,' + base64;
};



return qrcode;
})();
const HOUR = 3600000;

/** Titel, die mit dem Weg zu tun haben: Brücken, Straßen, Bus und Bahn. */
const WAY = new RegExp(
  [
    'brücke(?!n(?:forum|tag))', 'sperr', 'baustell', 'umleit', 'stadtbahn', 'straßenbahn', 'autobahn', 's-bahn', 'haltestell', 'haltepunkt',
    'fahrplan', 'streik', 'unfall', 'glätte', 'glatteis', 'verkehrschaos', 'verkehrskontroll', 'tempo \\d',
    '(?<!\\p{L})(?:stau(?!see|den|b)|bus(?!ch|iness|se?rl)|bahn|zug(?!\\p{L})|züge(?!\\p{L})|tunnel|linie s?\\d|[ab] ?\\d{1,3}(?!\\p{L}|\\d))',
  ].join('|'),
  'iu',
);

/** Davon das, was heute aufhalten kann; steht vorn. */
const ACUTE = /sperr|baustell|umleit|streik|unfall|glätte|glatteis|verkehrschaos|(?<!\p{L})stau(?!see|den|b)|fällt aus|fallen aus|verspät/iu;

/** Meldungen, die im Flur niemand vor den Kindern lesen möchte. */
const HARSH = /mord(?!en\b|sspaß)|tötung|getötet|totschlag|leiche|sexual|sexuell|vergewalt|missbrauch|kinderporn|messerangriff|messerattacke|erstochen|erschossen|enthauptet|suizid/iu;

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', ndash: '–', mdash: '—', hellip: '…', bdquo: '„', ldquo: '“', rdquo: '”', euro: '€' };

/** HTML zu einfachem Text. Entitäten erst nach dem Entfernen der Tags auflösen. */
function plain(html) {
  return String(html === null || html === undefined ? '' : html)
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, k) => {
      if (k[0] !== '#') return k in ENT ? ENT[k] : m;
      const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : Number(k.slice(1));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/** Zeitpunkt in ms oder null. Versteht ISO mit +0100 (ohne Doppelpunkt) und RSS-Datum. */
function when(s) {
  const t = Date.parse(String(s || '').trim().replace(/([+-]\d\d)(\d\d)$/, (m, a, b, i, all) => (/T/.test(all) ? `${a}:${b}` : m)));
  return Number.isFinite(t) ? t : null;
}

/** Manche Zeitung liefert Bilder mit 4000 Pixeln Breite; so groß zeigt sie kein Panel. */
const slim = (u) => u && u.replace(/([?&]w=)\d{4,}(?=&|$)/, '$11000');

const safeUrl = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null);

/** Angehängtes Video oder Audio (Podcast-Feeds); steht bei Feedparser unter "links". */
function media(e) {
  const l = [].concat(e.links || [], e.enclosures || []).find((x) => x && /^(?:video|audio)\//.test(x.type || '') && safeUrl(x.href));
  return l ? { media: l.href } : {};
}

/** Ein Eintrag aus dem Attribut "entries" von Feedparser, vereinheitlicht. */
function readEntry(e, source, order = 0) {
  if (!e || typeof e !== 'object') return null;
  let title = plain(e.title);
  const paid = /^\[([^\]]{1,6}\+)\]\s*/.exec(title);
  if (paid) title = title.slice(paid[0].length);
  title = title.replace(/^(?:[A-ZÄÖÜ]{2,7}(?:-[A-ZÄÖÜ]{1,5})?:\s*)+/, '');
  // Google News hängt „ - Quelle“ an den Titel und wiederholt beides als Kurztext.
  const google = /^https:\/\/news\.google\.com\//.test(e.link || '');
  if (google) title = title.replace(/\s+-\s+(?:(?!\s-\s).)+$/, '');
  // Der Deutschlandfunk stellt ein Stichwort voran: „Karibik - US-Kriegsschiff vor Kuba“.
  if (/^https:\/\/www\.deutschlandfunk\.de\//.test(e.link || '')) title = title.replace(/^.{2,60}?\s+-\s+(?=.{25})/, '');
  if (!title) return null;
  const text = google ? '' : plain(e.summary || e.description).replace(/^[^()]{2,60}\(ots\)\s*-\s*/, '').replace(/\s*(?:\.\.\.|…)$/, ' …');
  const image = safeUrl(e.image);
  return {
    title,
    text: text === title ? '' : text,
    paid: paid ? paid[1] : '',
    link: safeUrl(e.link) || '',
    image: image && !/home-assistant\.io\/images\/favicon/.test(image) ? slim(image) : null,
    t: when(e.published || e.updated || e.created),
    ...media(e),
    source,
    order,
  };
}

/** Vergleichsschlüssel ohne Ziffern, damit von „Update Nr. 11“ und „Nr. 12“ nur das neuere bleibt. */
const key = (s) => s.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim();
const words = (s) => new Set(key(s).split(' ').filter((w) => w.length > 4));

function similar(a, b) {
  if (key(a) === key(b)) return true;
  const x = words(a);
  const y = words(b);
  const same = [...x].filter((w) => y.has(w)).length;
  return same >= 3 && same / Math.min(x.size, y.size) >= 0.6;
}

/** Doppelte entfernen; bei gleichen Meldungen bleibt die zuerst genannte, außer nur die andere hat einen Kurztext oder ist frei lesbar. */
function unique(items) {
  const out = [];
  for (const i of items) {
    const at = out.findIndex((o) => (o.link && o.link === i.link) || similar(o.title, i.title));
    if (at < 0) out.push(i);
    else if ((!out[at].text && i.text) || (out[at].paid && !i.paid && i.text)) out[at] = i;
  }
  return out;
}

const has = (list, s) => list.some((w) => s.toLowerCase().includes(String(w).toLowerCase()));

const isHarsh = (i) => HARSH.test(`${i.title} ${i.text}`);
const isWay = (i, extra = []) => WAY.test(i.title) || has(extra, i.title);

/** Punkte für die Reihenfolge, in Stunden: neu ist gut, Nähe zählt extra, Bezahlartikel und Randorte rutschen ab. */
function rank(i, near, far, now) {
  const age = i.t === null ? 48 : Math.max(0, (now - i.t) / HOUR);
  const place = has(near, i.title) ? 24 : has(near, i.text) ? 12 : has(far, i.title) ? -18 : 0;
  return -age + place - (i.paid ? 12 : 0);
}

/**
 * Regionale Meldungen aufteilen: unterwegs (bis 3), Aufmacher und Liste, zusammen `count`.
 * Eine Quelle füllt höchstens die Hälfte der Liste, solange es andere gibt.
 */
function region(items, { now, near = [], far = [], way = [], count = 8, wayMax = 3, wayHours = 24, hours = 96 }) {
  const byNew = (a, b) => (b.t || 0) - (a.t || 0);
  const all = unique([...items].sort(byNew));
  const young = (i, h) => i.t !== null && now - i.t < h * HOUR;
  const road = all.filter((i) => isWay(i, way) && young(i, wayHours))
    .sort((a, b) => ACUTE.test(b.title) - ACUTE.test(a.title) || !!a.paid - !!b.paid).slice(0, wayMax);
  const left = all.filter((i) => !road.includes(i)).sort((a, b) => rank(b, near, far, now) - rank(a, near, far, now));
  const rest = [...left.filter((i) => young(i, hours)), ...left.filter((i) => !young(i, hours))];
  const lead = rest.find((i) => i.image) || rest[0] || null;
  const n = Math.max(0, count - road.length - (lead ? 1 : 0));
  const cap = Math.ceil(n / 2);
  const used = {};
  const pool = rest.filter((i) => i !== lead);
  const list = pool.filter((i) => (used[i.source] = (used[i.source] || 0) + 1) <= cap).slice(0, n);
  for (const i of pool) if (list.length < n && !list.includes(i)) list.push(i);
  return { road, lead, list };
}

/**
 * Top-Meldungen: je Quelle gilt die Reihenfolge des Feeds, weil die Redaktion sie festlegt.
 * Die Quellen wechseln sich ab; zuerst kommt von jeder die oberste.
 */
function tops(items, { now, count = 5, hours = 36, not = [] }) {
  const mixed = [];
  const at = {};
  for (const i of [...items].sort((a, b) => a.order - b.order)) {
    const n = at[i.entity] = (at[i.entity] || 0) + 1;
    mixed.push({ i, n });
  }
  mixed.sort((a, b) => a.n - b.n);
  const all = unique(mixed.map((m) => m.i)).filter((i) => !not.some((o) => o.link === i.link || similar(o.title, i.title)));
  const young = all.filter((i) => i.t !== null && now - i.t < hours * HOUR);
  return (young.length ? young : all).slice(0, count);
}

/** "06:00-09:00" als Minuten seit Mitternacht; false schaltet den Morgenmodus ab. */
function readMorning(v) {
  if (v === false || v === null || v === '') return null;
  const m = /^(\d{1,2}):(\d\d)\s*[-–]\s*(\d{1,2}):(\d\d)$/.exec(String(v).trim());
  const [from, to] = m ? [m[1] * 60 + Number(m[2]), m[3] * 60 + Number(m[4])] : [];
  if (!m || !(from < to) || to > 1440) throw new Error('ha-news-card: "morning" braucht die Form "06:00-09:00" oder false');
  return { from, to };
}

const isMorning = (m, d) => !!m && d.getHours() * 60 + d.getMinutes() >= m.from && d.getHours() * 60 + d.getMinutes() < m.to;

/** Fünf Schlagzeilen für morgens: drei aus der Region, dazu Deutschland und Welt. */
function headlines(regional, others, count = 5) {
  const first = others.map((s) => s[0]).filter(Boolean);
  const near = regional.slice(0, Math.max(0, count - first.length));
  return [...near, ...first];
}

const two = (n) => String(n).padStart(2, '0');
const DAY = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** „vor 12 min“, „heute 07:10“, „gestern 10:54“, „Montag 15:18“ oder „12.12.“ */
function ago(t, now) {
  if (t === null) return '';
  const min = Math.floor((now - t) / 60000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} min`;
  const d = new Date(t);
  const n = new Date(now);
  const days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / (24 * HOUR));
  const hm = `${two(d.getHours())}:${two(d.getMinutes())}`;
  if (days === 0) return `heute ${hm}`;
  if (days === 1) return `gestern ${hm}`;
  if (days < 7) return `${DAY[d.getDay()]} ${hm}`;
  return `${d.getDate()}.${d.getMonth() + 1}.`;
}

/** Feeds einer Rubrik: Text, Liste von Texten oder Liste aus { entity, name }. */
function readFeeds(v, where) {
  const list = v === undefined || v === null ? [] : [].concat(v);
  return list.map((f) => {
    const o = typeof f === 'string' ? { entity: f } : f || {};
    if (typeof o.entity !== 'string' || !/^sensor\./.test(o.entity)) throw new Error(`ha-news-card: Unter "${where}" fehlt bei einem Feed "entity: sensor.…"`);
    return { entity: o.entity, name: o.name || '' };
  });
}

/** Alle Meldungen einer Rubrik und die Feeds, die gerade nichts liefern. */
function collect(states, feeds, { hide = [], quiet = true } = {}) {
  const items = [];
  const down = [];
  for (const f of feeds) {
    const s = states && states[f.entity];
    const name = f.name || (s && s.attributes && s.attributes.friendly_name) || f.entity;
    const entries = s && s.attributes && s.attributes.entries;
    if (!Array.isArray(entries) || s.state === 'unavailable') {
      down.push(name);
      continue;
    }
    entries.forEach((e, i) => {
      const x = readEntry(e, name, i);
      if (x && !(quiet && isHarsh(x)) && !has(hide, x.title)) items.push({ ...x, entity: f.entity });
    });
  }
  return { items, down };
}

const DAYS7 = 7 * 24 * HOUR;
const idOf = (i) => i.link || i.title;

/**
 * Merkt sich, wann eine Meldung zum ersten Mal auf diesem Gerät ankam.
 * mem: { feeds: [entity], first: { id: ms } }; negativ heißt „war beim ersten Blick auf den Feed schon da“.
 * Gibt den neuen Stand zurück, oder denselben, wenn nichts dazukam.
 */
function remember(mem, items, now) {
  const old = mem && Array.isArray(mem.feeds) && mem.first && typeof mem.first === 'object' ? mem : { feeds: [], first: {} };
  const here = new Set(items.map(idOf));
  const first = {};
  let changed = old !== mem;
  for (const [id, t] of Object.entries(old.first)) {
    if (here.has(id) || now - Math.abs(t) < DAYS7) first[id] = t;
    else changed = true;
  }
  for (const i of items) {
    const id = idOf(i);
    if (id in first) continue;
    // Bekanntes ohne Marke bekommt die Zeit negativ: So altert es, gilt aber nie als neu.
    first[id] = old.feeds.includes(i.entity) ? now : -now;
    changed = true;
  }
  const feeds = [...new Set([...old.feeds, ...items.map((i) => i.entity)])];
  if (feeds.length !== old.feeds.length) changed = true;
  return changed ? { feeds, first } : mem;
}

/** Neu auf diesem Gerät: seit höchstens einer Stunde. */
const isNew = (mem, i, now, since = now - HOUR) => {
  const t = mem && mem.first ? mem.first[idOf(i)] : 0;
  return t > 0 && t >= since && now - t < HOUR;
};

/** Livesender: YouTube-Kanal (zeigt, was dort gerade live läuft) oder ein festes Video. */
function readLive(list) {
  if (list === undefined || list === null) return [];
  return [].concat(list).map((s) => {
    const { name, channel, video } = s || {};
    const ok = name && (video ? /^[\w-]{11}$/.test(video) : /^UC[\w-]{22}$/.test(channel || ''));
    if (!ok) throw new Error('ha-news-card: Unter "live" braucht jeder Sender "name" und "channel" (YouTube-Kanal-ID, UC…) oder "video" (YouTube-Video-ID)');
    return { name: String(name), channel, video };
  });
}

/** Ohne Lautsprecher bittet `captions` YouTube um Untertitel; nicht jeder Livestream hat welche. */
function liveUrl(s, origin, captions = false) {
  const q = new URLSearchParams({ autoplay: 1, mute: 1, playsinline: 1, rel: 0, hl: 'de', enablejsapi: 1, origin });
  if (captions) {
    q.set('cc_load_policy', 1);
    q.set('cc_lang_pref', 'de');
  }
  if (!s.video) q.set('channel', s.channel);
  return `https://www.youtube.com/embed/${s.video || 'live_stream'}?${q}`;
}

// Warnfenster: zeigt eine NINA-Warnung mit ihrem Gebiet auf der Landkarte. Die Fläche holt Home Assistant
// über rest_command.nina_gebiet (examples/nina-gebiet.yaml), weil der Browser sie nicht direkt laden darf.

// OpenStreetMap verlangt den Referer (Nutzungsregeln), Home Assistant verbietet ihn: deshalb referrerpolicy am Bild.
const OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const MAP_W = 860;
const GONE = '#C4C4C4'; // so färbt NINA aufgehobene Gebiete
const COUNT = 5; // mehr Orte passen nicht neben die Karte

// ---------- Rechnen ----------

function project(lat, lon, z) {
  const n = 256 * 2 ** z;
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
}

/** GeoJSON zu einer Liste von Flächen, je Fläche Ringe aus [lon, lat]. Aufgehobene Teile nur, wenn nichts anderes da ist. */
function readArea(geo) {
  let g = geo;
  if (typeof g === 'string') { try { g = JSON.parse(g); } catch (e) { return null; } }
  const list = g && Array.isArray(g.features) ? g.features : g && g.geometry ? [g] : null;
  if (!list) return null;
  const live = list.filter((f) => !(f && f.properties && String(f.properties.fillColor).toUpperCase() === GONE));
  const ok = (ring) => Array.isArray(ring) && ring.length >= 3 && ring.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  const out = [];
  const add = (x) => {
    if (!x) return;
    if (x.type === 'GeometryCollection') (x.geometries || []).forEach(add);
    const polys = x.type === 'Polygon' ? [x.coordinates] : x.type === 'MultiPolygon' ? x.coordinates : [];
    (polys || []).forEach((p) => { if (Array.isArray(p) && p.length && p.every(ok)) out.push(p); });
  };
  (live.length ? live : list).forEach((f) => add(f && f.geometry));
  return out.length ? out : null;
}

const inRing = (ring, x, y) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i];
    const [c, d] = ring[j];
    if ((b > y) !== (d > y) && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
};
/** Liegt der Punkt in der Fläche? Ring 0 ist der Rand, weitere Ringe sind Löcher. */
const inPoly = (poly, x, y) => inRing(poly[0], x, y) && !poly.slice(1).some((r) => inRing(r, x, y));

/** Abstand in Metern zum nächsten Rand einer Fläche. */
function edge(poly, lat, lon) {
  const ky = 111195;
  const kx = ky * Math.cos((lat * Math.PI) / 180);
  let best = Infinity;
  for (const ring of poly) {
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const ax = (p[0] - lon) * kx;
      const ay = (p[1] - lat) * ky;
      const dx = (q[0] - p[0]) * kx;
      const dy = (q[1] - p[1]) * ky;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    });
  }
  return best;
}

/** { inside, dist, poly } für einen Ort: poly ist die Fläche, in der er liegt, sonst die nächste. */
function locate(area, { lat, lon }) {
  const inside = area.find((p) => inPoly(p, lon, lat));
  if (inside) return { inside: true, dist: 0, poly: inside };
  return area.map((poly) => ({ inside: false, dist: edge(poly, lat, lon), poly })).sort((a, b) => a.dist - b.dist)[0];
}

const far = (m) => (m < 950 ? `${Math.max(50, Math.round(m / 50) * 50)} m` : m < 9950 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m / 1000)} km`);

/** Ausschnitt { zoom, x, y } (linke obere Ecke in Pixeln), der alle Punkte zeigt; null, wenn er kleiner als min wäre. */
function fit(points, w, h, min) {
  const p = points.map(([lon, lat]) => project(lat, lon, 0));
  const x0 = Math.min(...p.map((q) => q.x));
  const x1 = Math.max(...p.map((q) => q.x));
  const y0 = Math.min(...p.map((q) => q.y));
  const y1 = Math.max(...p.map((q) => q.y));
  const zoom = Math.min(14.5, Math.log2((w - 120) / Math.max(x1 - x0, 1e-9)), Math.log2((h - 130) / Math.max(y1 - y0, 1e-9)));
  if (zoom < min) return null;
  const k = 2 ** zoom;
  return { zoom, x: ((x0 + x1) / 2) * k - w / 2, y: ((y0 + y1) / 2) * k - h / 2 };
}

/**
 * Ring in Pixeln als SVG-Pfad mit runden Ecken. Nur fürs Auge: gerechnet wird immer mit der amtlichen Fläche.
 * Dicht neben einem Ort (keep) bleibt die Ecke fast spitz, damit er nicht auf der falschen Seite zu liegen scheint.
 */
function smooth(ring, keep = [], radius = 34) {
  const p = ring.filter((q, i) => { const o = ring[(i + 1) % ring.length]; return Math.hypot(q[0] - o[0], q[1] - o[1]) > 0.5; });
  const f = (q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  if (p.length < 3) return `M${ring.map(f).join('L')}Z`;
  return `${p.map((c, i) => {
    const r = keep.some((k) => Math.hypot(k[0] - c[0], k[1] - c[1]) < 2 * radius) ? 6 : radius;
    const to = (o) => { const d = Math.hypot(o[0] - c[0], o[1] - c[1]); const t = Math.min(r, d / 2) / d; return [c[0] + (o[0] - c[0]) * t, c[1] + (o[1] - c[1]) * t]; };
    return `${i ? 'L' : 'M'}${f(to(p[(i || p.length) - 1]))}Q${f(c)} ${f(to(p[(i + 1) % p.length]))}`;
  }).join('')}Z`;
}

// ---------- Texte ----------

/** HTML zu Text mit Absätzen: harte Umbrüche mitten im Satz verschwinden, Aufzählungen bleiben. */
function paragraphs(html) {
  const out = [];
  let gap = true;
  for (const raw of String(html === null || html === undefined ? '' : html).split(/<br\s*\/?>|<\/p>|\n/i)) {
    const line = plain(raw);
    if (!line) { gap = true; continue; }
    if (!gap && out.length && !/[.!?:;]$/.test(out[out.length - 1]) && !/^[-–•*]\s/.test(line)) out[out.length - 1] += ` ${line}`;
    else out.push(line);
    gap = false;
  }
  return out;
}

/** Verhaltenshinweise als einzelne Schritte; was der Wetterdienst davor über die Gefahr schreibt, steht in danger. */
function readSteps(html) {
  const all = paragraphs(html);
  const at = all.findIndex((l) => /^Handlungsempfehlungen:?/i.test(l));
  const text = at < 0 && /Handlungsempfehlungen:/i.test(all.join(' ')) ? all.join(' ').split(/Handlungsempfehlungen:/i) : null;
  const danger = text ? text[0].trim() : at > 0 ? all.slice(0, at).join(' ') : '';
  const src = text ? [text[1]] : at < 0 ? all : all.slice(at).map((l) => l.replace(/^Handlungsempfehlungen:?\s*/i, ''));
  const steps = src
    .flatMap((l) => (text || at >= 0 ? l.split(/;\s+/) : [l]))
    .flatMap((l) => l.replace(/^[-–•*]\s+/, '').split(/(?<=[^\s.]{2}[.!?])\s+(?=[A-ZÄÖÜ])/u))
    .map((l) => l.trim().replace(/[.;]$/, ''))
    .filter(Boolean)
    .map((l) => l[0].toUpperCase() + l.slice(1));
  return { steps: [...new Set(steps)], danger };
}

// ---------- Orte ----------

const KIND = [['home', /zuhause|zu hause|^home$/i], ['kita', /kita|kinderg|krippe/i], ['school', /schul/i], ['work', /büro|arbeit|office|^hq$|firma/i]];

/** Orte aus den Zonen von Home Assistant, Zuhause immer zuerst. places: Zonen oder { zone, name }. */
function readPlaces(hass, places, persons) {
  const st = hass.states;
  const cfg = hass.config || {};
  const list = [{ zone: 'zone.home' }, ...[].concat(places || []).map((p) => (typeof p === 'string' ? { zone: p } : p || {})).filter((p) => p.zone !== 'zone.home')];
  const allowed = Array.isArray(persons) ? persons : null;
  return list.map(({ zone, name }, i) => {
    const s = st[zone];
    const a = (s && s.attributes) || {};
    const lat = Number(a.latitude ?? (i ? NaN : cfg.latitude));
    const lon = Number(a.longitude ?? (i ? NaN : cfg.longitude));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const label = name || (i ? a.friendly_name || zone.slice(5) : 'Zuhause');
    const here = (a.persons || []).filter((p) => st[p] && (!allowed || allowed.includes(p))).map((p) => st[p].attributes.friendly_name || p.slice(7));
    return { id: zone, name: label, kind: i ? (KIND.find(([, r]) => r.test(label)) || ['pin'])[0] : 'home', lat, lon, here };
  }).filter(Boolean).slice(0, COUNT);
}

/** Die Antwort in der Kopfzeile. */
function answer(places, clear) {
  if (clear) return 'Entwarnung';
  const home = places.find((p) => p.id === 'zone.home');
  if (home && home.at.inside) return 'Euer Haus liegt im Warngebiet';
  const hit = places.filter((p) => p.at.inside).map((p) => p.name);
  if (hit.length) return `${hit.length > 1 ? `${hit.slice(0, -1).join(', ')} und ${hit[hit.length - 1]} liegen` : `${hit[0]} liegt`} im Warngebiet, euer Haus nicht`;
  return 'Euer Haus liegt nicht im Warngebiet';
}

// ---------- Fenster ----------

const PATH = {
  warn: '<path d="M12 3.500 2.500 20h19zM12 10v4.500M12 17.300v.2"/>',
  ok: '<path d="M4 12.500l5 5L20 6.500"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  home: '<path d="M4 11 12 4l8 7M6 9.500V20h12V9.500M10 20v-5h4v5"/>',
  school: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0V11"/>',
  kita: '<circle cx="12" cy="12" r="9"/><path d="M8.500 14.500c2 2.500 5 2.500 7 0M9 9.500v.2M15 9.500v.2"/>',
  work: '<path d="M3 8h18v12H3zM8 8V4h8v4M3 13h18"/>',
  pin: '<path d="M12 21s-6.500-5.600-6.500-11a6.500 6.500 0 0 1 13 0c0 5.400-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  win: '<path d="M4 3h16v18H4zM12 3v18M4 12h16"/>',
  radio: '<path d="M3 9h18v11H3zM6 9l11-5"/><circle cx="8" cy="14.500" r="2.500"/><path d="M14 13h4M14 16h4"/>',
  phone: '<path d="M5 3h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4c0 1-1 2-2 2C10 21 3 13 3 5c0-1 1-2 2-2z"/>',
  drop: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
  dot: '<path d="M9 6l6 6-6 6"/>',
};
const STEP = [['win', /fenster|türen/i], ['radio', /radio|fernseh|informieren sie sich/i], ['phone', /notruf|110|112/i], ['drop', /wasser|gewässer/i]];
const svg = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${PATH[n]}</svg>`;

const WARN_STYLE = `
.full{padding:0;background:var(--bg);--bg:#F2F4F6;--card:#FFF;--inner:#EEF1F4;--line:#D9DFE5;--text:#16202A;--muted:#55626E;--border:#B5C0CA;--good:#13795C;--okf:#13795C;--on:#fff}
.full .wm{--a:#E0A100;--at:#8A5D00;--al:#16202A}.full .wm[data-level="high"]{--a:#D64545;--at:#C22F2F;--al:#fff}.full .wm[data-level="off"]{--a:#7A8794;--at:#55626E;--al:#fff}
.full[data-dark]{--bg:#0F1418;--card:#182028;--inner:#1F2933;--line:#26313B;--text:#E8EEF2;--muted:#9AA8B4;--border:#33414D;--good:#5FD4B1;--okf:#5FD4B1;--on:#0F1418}
.full[data-dark] .wm{--a:#F2B544;--at:#F2B544;--al:#16202A}.full[data-dark] .wm[data-level="high"]{--a:#FF6B6B;--at:#FF6B6B;--al:#16202A}.full[data-dark] .wm[data-level="off"]{--a:#9AA8B4;--at:#9AA8B4;--al:#16202A}
.wm{flex:none;width:1280px;height:1024px;padding:16px;display:grid;gap:12px;grid-template-columns:${MAP_W}px minmax(0,1fr);background:var(--bg);color:var(--text);font-size:15px;line-height:1.35;font-variant-numeric:tabular-nums}
.wm .c{background:var(--card);border-radius:12px;padding:18px 20px;overflow:hidden;display:flex;flex-direction:column;min-width:0;min-height:0}
.wm .i{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none;display:block}
.wm h3{margin:0;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted);display:flex;justify-content:space-between;gap:16px;flex:none}
.wm h3 em{font-style:normal;font-weight:600;font-size:13px;letter-spacing:0;text-transform:none}
.wm .hd{grid-column:1/3;flex-direction:row;align-items:center;gap:20px;padding:0 20px}
.wm .ic{width:64px;height:64px;flex:none;border-radius:12px;display:grid;place-items:center;color:var(--at);background:color-mix(in srgb,var(--a) 15%,transparent)}.wm .ic.ok{color:var(--good);background:color-mix(in srgb,var(--good) 15%,transparent)}.wm .ic .i{width:36px;height:36px}
.wm .tt{flex:1;min-width:0}.wm .tt b{display:block;font-size:28px;line-height:1.15;font-weight:700}.wm .tt span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:16px;line-height:1.25;color:var(--muted);margin-top:4px}
.wm .clk{flex:none;text-align:right}.wm .clk b{display:block;font-size:34px;line-height:1;font-weight:700}.wm .clk span{font-size:13px;color:var(--muted)}
.wm .hd button{flex:none;height:46px;padding:0 16px;border:1px solid var(--border);border-radius:10px;display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700}
.wm button:focus-visible{outline:3px solid var(--text);outline-offset:2px}
.wm .mp{padding:0;position:relative;background:var(--inner)}
.wm .mp img{position:absolute;display:block;max-width:none;filter:saturate(.45) brightness(1.05)}
.full[data-dark] .mp img{filter:invert(1) hue-rotate(180deg) saturate(.35) brightness(.82) contrast(.9)}
.wm .mp>svg{position:absolute;inset:0;width:100%;height:100%}
.wm .pn{position:absolute;transform:translate(-50%,-17px);display:flex;flex-direction:column;align-items:center}.wm .pn.home{transform:translate(-50%,-22px)}
.wm .pn i{width:34px;height:34px;border-radius:50%;background:var(--okf);color:var(--on);display:grid;place-items:center;border:3px solid var(--card);box-shadow:0 2px 8px rgba(0,0,0,.3)}.wm .pn.in i{background:var(--a);color:var(--al)}.wm .pn.na i{background:var(--text);color:var(--card)}
.wm .pn .i{width:18px;height:18px}.wm .pn.home i{width:44px;height:44px}.wm .pn.home .i{width:24px;height:24px}
.wm .pn span{margin-top:5px;background:var(--card);border-radius:8px;padding:3px 9px;font-size:14px;font-weight:700;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.18)}
.wm .lb{position:absolute;transform:translate(-50%,-50%);background:var(--a);color:var(--al);border-radius:8px;padding:6px 12px;font-weight:700;white-space:nowrap;box-shadow:0 1px 5px rgba(0,0,0,.25)}
.wm .nt{position:absolute;left:16px;top:16px;max-width:620px;background:var(--text);color:var(--card);border-radius:18px;padding:7px 14px;font-size:14px;font-weight:600}
.wm .at{position:absolute;right:0;bottom:0;background:var(--card);font-size:10px;color:var(--muted);padding:2px 6px}
.wm .sd{display:flex;flex-direction:column;gap:12px;min-height:0;min-width:0}
.wm .do{flex:0 1 auto}.wm .do div{overflow:auto;margin-top:4px}
.wm .do p{margin:0;display:flex;gap:14px;align-items:center;font-size:18px;font-weight:600;line-height:1.25;padding:11px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}.wm .do p:last-child{border:0;padding-bottom:2px}.wm .do .i{width:28px;height:28px;color:var(--at)}
.wm .do.mid p{font-size:16px;padding:9px 0}.wm .do.long p{font-size:14px;padding:7px 0;font-weight:500;gap:10px}.wm .do.long .i{width:20px;height:20px}
.wm .pl{flex:1 0 auto}
.wm .rw{flex:1;min-height:56px;display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--line)}.wm .rw:last-child{border:0}
.wm .rw div{flex:1;min-width:0}.wm .rw b{display:block;font-size:18px;line-height:1.2}.wm .rw small{font-size:14px;color:var(--muted)}
.wm .bd{flex:none;border-radius:20px;padding:5px 12px;font-size:14px;font-weight:700;color:var(--good);background:color-mix(in srgb,var(--good) 15%,transparent)}.wm .bd.in{color:var(--at);background:color-mix(in srgb,var(--a) 17%,transparent)}
.wm .ft{grid-column:1/3;flex-direction:row;gap:20px;padding:16px 20px}.wm .ft>div:first-child{flex:1;min-width:0;display:flex;flex-direction:column}
.wm .ft section{overflow:auto;margin-top:6px}.wm .ft p{margin:0 0 6px;font-size:16px;line-height:1.42;white-space:normal}.wm .ft.long p{font-size:15px}
.wm .cd{flex:none;width:100px;font-size:11px;line-height:1.2;text-align:center;color:var(--muted)}.wm .cd .qr{width:84px;height:84px;margin:0 auto 4px;border-radius:6px}
`;

/**
 * Das ganze Fenster als HTML.
 * a: Meldung aus readWarning; area: Flächen, null = nicht abrufbar, undefined = wird noch geladen.
 */
function warnWindow(a, area, places, { e, meta, code = '', dark = false, note = '', scale = 1 }) {
  const { steps, danger } = readSteps(a.raw.todo);
  const text = [...paragraphs(a.raw.text), ...(danger ? [danger] : [])];
  const size = text.join(' ').length;
  const foot = size > 700 ? 210 : size > 330 ? 168 : 132;
  const h = 1024 - 32 - 112 - 24 - foot;
  const pl = places.map((p) => ({ ...p, at: area ? locate(area, p) : null }));
  const home = pl.find((p) => p.id === 'zone.home');
  const hit = area && pl.some((p) => p.at.inside);
  const level = a.clear ? 'off' : a.rank >= 3 ? 'high' : 'low';
  const title = area ? answer(pl, a.clear) : area === null ? 'Warngebiet nicht abrufbar' : 'Warngebiet wird geladen …';
  const rim = area && home && !home.at.inside && !a.clear ? ` · nächster Rand ${far(home.at.dist)} vom Haus` : '';
  const fine = a.clear || (area && !hit);

  // Ausschnitt: möglichst alles, sonst die Fläche in der Nähe, zuletzt nur die eigenen Orte.
  let map = '';
  if (pl.length) {
    const spots = pl.map((p) => [p.lon, p.lat]);
    const near = area && (home || pl[0]).at.poly;
    const all = area ? area.flatMap((p) => p[0]) : [];
    const view = (area && (fit([...spots, ...all], MAP_W, h, 10) || fit([...spots, ...near[0]], MAP_W, h, 10) || fit([spots[0], ...near[0]], MAP_W, h, 9))) || fit(spots, MAP_W, h, 0);
    const px = ([lon, lat]) => { const q = project(lat, lon, view.zoom); return [q.x - view.x, q.y - view.y]; };
    const z = Math.round(view.zoom);
    const s = 256 * 2 ** (view.zoom - z);
    for (let x = Math.floor(view.x / s); x * s < view.x + MAP_W; x++) {
      for (let y = Math.floor(view.y / s); y * s < view.y + h; y++) {
        if (y < 0 || y >= 2 ** z) continue;
        map += `<img alt="" referrerpolicy="strict-origin-when-cross-origin" draggable="false" src="${OSM.replace('{z}', z).replace('{x}', ((x % 2 ** z) + 2 ** z) % 2 ** z).replace('{y}', y)}" style="left:${(x * s - view.x).toFixed(1)}px;top:${(y * s - view.y).toFixed(1)}px;width:${(s + 0.5).toFixed(1)}px;height:${(s + 0.5).toFixed(1)}px">`;
      }
    }
    const pins = pl.map((p) => ({ p, xy: px([p.lon, p.lat]) }));
    if (area) {
      const shapes = area.map((p) => p.map((r) => r.map(px)));
      map += `<svg viewBox="0 0 ${MAP_W} ${h}">${shapes.map((p) => `<path fill-rule="evenodd" fill="var(--a)" fill-opacity=".24" stroke="var(--a)" stroke-width="4" stroke-linejoin="round" d="${p.map((r) => smooth(r, pins.map((q) => q.xy))).join('')}"/>`).join('')}</svg>`;
      // Beschriftung: Stelle in der Fläche, die keinen Ort verdeckt und möglichst mittig liegt.
      const free = [];
      shapes.forEach((p) => {
        const xs = p[0].map((q) => q[0]);
        const ys = p[0].map((q) => q[1]);
        const [l, r, t, b] = [Math.max(90, Math.min(...xs)), Math.min(MAP_W - 90, Math.max(...xs)), Math.max(70, Math.min(...ys)), Math.min(h - 40, Math.max(...ys))];
        for (let i = 1; i < 10; i++) {
          for (let j = 1; j < 10; j++) {
            const x = l + ((r - l) * i) / 10;
            const y = t + ((b - t) * j) / 10;
            if (r > l && b > t && inPoly(p, x, y) && !pins.some(({ xy }) => Math.abs(xy[0] - x) < 125 && Math.abs(xy[1] + 14 - y) < 62)) free.push([Math.hypot(x - (l + r) / 2, y - (t + b) / 2), x, y]);
          }
        }
      });
      free.sort((m, n) => m[0] - n[0]);
      if (free[0]) map += `<div class="lb" style="left:${free[0][1].toFixed()}px;top:${free[0][2].toFixed()}px">${a.clear ? 'Aufgehoben' : 'Warngebiet'}</div>`;
    }
    const shown = [];
    let dots = '';
    for (const { p, xy } of pins) {
      const tag = !shown.some((q) => Math.abs(q[0] - xy[0]) < 85 && Math.abs(q[1] - xy[1]) < 66);
      if (tag) shown.push(xy);
      dots = `<div class="pn ${p.kind === 'home' ? 'home ' : ''}${!p.at ? 'na' : p.at.inside ? 'in' : ''}" style="left:${xy[0].toFixed(1)}px;top:${xy[1].toFixed(1)}px"><i>${svg(p.kind)}</i>${tag ? `<span>${e(p.name)}</span>` : ''}</div>${dots}`; // Zuhause liegt obenauf
    }
    map += `${dots}<div class="at">© OpenStreetMap-Mitwirkende</div>`;
  }
  const hint = note || (area === null ? 'Das Gebiet ließ sich gerade nicht laden. Bitte Meldung und Radio beachten.' : '');
  const chars = steps.join('').length;
  return `<div class="shade full"${dark ? ' data-dark' : ''}><div class="wm" role="dialog" aria-modal="true" aria-label="${e(a.title)}" data-level="${level}" style="transform:scale(${scale});grid-template-rows:112px ${h}px ${foot}px">
<div class="c hd"><div class="ic${fine ? ' ok' : ''}">${svg(fine ? 'ok' : 'warn')}</div><div class="tt"><b>${e(title)}</b><span>${e(a.title)}${rim}</span></div><div class="clk"><b></b><span></span></div>${a.band ? '<button data-do="read">Gelesen</button>' : ''}<button data-do="close">${svg('x')}Schließen</button></div>
<div class="c mp">${map}${hint ? `<div class="nt">${e(hint)}</div>` : ''}</div>
<div class="sd">${steps.length ? `<div class="c do${chars > 420 || steps.length > 6 ? ' long' : chars > 170 || steps.length > 4 ? ' mid' : ''}"><h3>${area && !hit && !a.clear ? 'Was im Warngebiet gilt' : 'Was jetzt tun'}</h3><div>${steps.map((t) => `<p>${svg((STEP.find(([, r]) => r.test(t)) || ['dot'])[0])}${e(t)}</p>`).join('')}</div></div>` : ''}
<div class="c pl"><h3>Eure Orte</h3>${pl.map((p) => `<div class="rw">${svg(p.kind)}<div><b>${e(p.name)}</b>${p.here.length ? `<small>${e(p.here.join(', '))}</small>` : ''}</div>${p.at ? `<span class="bd${p.at.inside ? ' in' : ''}">${p.at.inside ? 'im Gebiet' : `${far(p.at.dist)} entfernt`}</span>` : ''}</div>`).join('')}</div></div>
<div class="c ft${foot > 132 ? ' long' : ''}"><div><h3>Meldung im Wortlaut <em>${e(meta)}</em></h3><section>${text.map((t) => `<p>${e(t)}</p>`).join('') || '<p>Kein weiterer Text.</p>'}</section></div>${code ? `<div class="cd">${code}Mehr am Handy</div>` : ''}</div></div></div>`;
}

// Eilband: rotes Band über dem ganzen Dashboard, egal welche Ansicht offen ist. Läuft neben der
// Karte, sobald Home Assistant diese Datei geladen hat. Quellen: NINA-Integration und der Sensor
// für Tagesschau-Eilmeldungen (examples/feeds.yaml) oder die Integration Eilwacht.

const ALERT_OFF = 'ha-news-card-eilband-aus'; // gesetzt durch „alert: false“ in der Karte
const ALERT_PLACES = 'ha-news-card-orte'; // Orte und Personen fürs Warnfenster, aus der Karte gemerkt
const OPEN_EVENT = 'ha-nina-warnung'; // andere Karten öffnen damit das Warnfenster: detail { entity_id }
const AREA_ACTION = 'nina_gebiet'; // rest_command aus examples/nina-gebiet.yaml
const ALERT_READ = 'ha-news-card-gelesen';
const ALERT_TEST = 'eilband-test'; // ?eilband-test an der Adresse zeigt ein Beispiel
const NEWS_SENSOR = 'sensor.news_eilmeldung';
const NEWS_FOR = 3 * HOUR; // älter ist keine Eilmeldung mehr, auch wenn sie noch auf der Seite steht
const READ_FOR = 12 * HOUR; // so lange bleibt Weggetipptes weg, auch wenn die Warnung nur verlängert wird
const MIN_WIDTH = 1000; // Handys bleiben ohne Band
const TURN = 8000;
const SHEET_FOR = 90000;
const WINDOW_FOR = 5 * 60000; // das Warnfenster braucht mehr Lesezeit, jede Berührung verlängert
const NO_STATE = ['unavailable', 'unknown', '', undefined, null];
const RANK = { extreme: 4, severe: 3, moderate: 1, minor: 0 };

const safeLink = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null);
const time = (v) => {
  const t = Date.parse(v || '');
  return Number.isFinite(t) ? t : null;
};

/** Alle aktiven Warnsensoren der NINA-Integration. */
function ninaSensors(hass) {
  const reg = hass.entities || {};
  return Object.keys(hass.states).filter((id) => id.startsWith('binary_sensor.') && reg[id] && reg[id].platform === 'nina' && hass.states[id].state === 'on');
}

/**
 * Eine NINA-Warnung als Meldung oder null, wenn sie kein Band wert ist.
 * d kommt aus der Aktion nina.get_details oder, bei älterem Home Assistant, aus den Attributen.
 * Fehlt die Schwere, wird gezeigt: lieber einmal zu viel als eine Warnung verschluckt.
 * any: auch leichte Warnungen und Entwarnungen, wenn jemand sie gezielt antippt.
 */
function readWarning(d, now, any = false) {
  const title = plain(d && d.headline) || 'Amtliche Warnung';
  const level = String((d && d.severity) || '').toLowerCase();
  const rank = level in RANK ? RANK[level] : 2;
  const end = time(d && d.expires);
  const clear = /entwarnung|aufhebung/i.test(title);
  const band = rank >= 2 && !clear && !(end && end <= now);
  if (!band && !any) return null;
  return {
    id: `nina|${level}|${d && d.headline ? title : (d && d.id) || title}`,
    label: 'Amtliche Warnung',
    title,
    text: plain(d && d.description),
    todo: plain(d && d.recommended_actions),
    source: plain(d && d.sender) || 'NINA',
    from: time(d && d.start),
    end,
    link: safeLink(d && d.web),
    rank,
    clear,
    band,
    nina: (d && d.id) || null,
    raw: { text: (d && d.description) || '', todo: (d && d.recommended_actions) || '' },
  };
}

/** „Stand: 21.10.2026 11:25 Uhr“ in der Zeitzone des Geräts. */
function readStand(s) {
  const m = /(\d{1,2})\.(\d{1,2})\.(\d{4}),?\s+(\d{1,2}):(\d{2})/.exec(s || '');
  return m ? new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5]).getTime() : null;
}

/** Laufende Eilmeldungen aus dem eigenen Sensor (breakingNews) oder aus Eilwacht (titles, urls). */
function readBreaking(hass, now) {
  const reg = hass.entities || {};
  const own = hass.states[NEWS_SENSOR];
  let list = [];
  if (own && !NO_STATE.includes(own.state)) {
    const raw = own.attributes && own.attributes.breakingNews;
    list = Array.isArray(raw) ? raw : [];
  } else {
    const id = Object.keys(reg).find((e) => reg[e].platform === 'eilwacht' && reg[e].translation_key === 'breaking_active');
    const s = id && hass.states[id];
    if (s && s.state === 'on') {
      const { titles, urls } = s.attributes;
      list = (Array.isArray(titles) ? titles : []).map((headline, i) => ({ headline, url: urls && urls[i], seen: time(s.last_changed) }));
    }
  }
  return list.map((n) => {
    const title = plain(n && n.headline);
    if (!title) return null;
    const from = readStand(n.date) || n.seen || null;
    if (from && now - from > NEWS_FOR) return null;
    let link = null;
    try { link = n.url ? safeLink(new URL(n.url, 'https://www.tagesschau.de/').href) : null; } catch (e) { /* ohne Link */ }
    return { id: `news|${n.id || title}`, label: 'Eilmeldung', title, text: plain(n.text), todo: '', source: 'Tagesschau', from, end: null, link, rank: 3 };
  }).filter(Boolean);
}

/** Was im Band steht: Schwerstes zuerst, Weggetipptes und Doppeltes nicht. */
function pickAlerts(list, read, now) {
  const seen = new Set();
  return list.filter((a) => {
    if (seen.has(a.id) || now - (read[a.id] || 0) < READ_FOR) return false;
    seen.add(a.id);
    return true;
  }).sort((a, b) => b.rank - a.rank);
}

/** „21:05“, an einem anderen Tag mit Datum. */
const clock = (t, now) => {
  const d = new Date(t);
  const hm = `${two(d.getHours())}:${two(d.getMinutes())}`;
  return d.toDateString() === new Date(now).toDateString() ? hm : `${d.getDate()}.${d.getMonth() + 1}., ${hm}`;
};

function alertMeta(a, now) {
  const t = [a.source];
  if (a.from && a.from > now) t.push(`ab ${clock(a.from, now)} Uhr`);
  else if (a.label === 'Eilmeldung' && a.from) t.push(`${clock(a.from, now)} Uhr`);
  if (a.end) t.push(`bis ${clock(a.end, now)} Uhr`);
  return t.join(' · ');
}

/** Ausgedachtes Gebiet um das eigene Haus, damit sich das Warnfenster ohne echte Warnung ansehen lässt. */
const exampleArea = ({ lat, lon }) => [[[-0.016, 0.006], [-0.007, 0.011], [0.006, 0.009], [0.014, 0.002], [0.019, -0.009], [0.018, -0.018], [0.012, -0.02], [0.002, -0.017], [-0.011, -0.01], [-0.017, -0.001]].map(([x, y]) => [lon + x, lat + y])];

const EXAMPLE = [
  { id: 'test|1', label: 'Amtliche Warnung', title: 'Beispiel: Unwetterwarnung vor schweren Sturmböen', text: 'So sieht eine amtliche Warnung aus. Dieses Beispiel erscheint nur mit „eilband-test“ in der Adresse.', todo: 'Fenster und Türen schließen, lose Gegenstände im Garten sichern.', source: 'Deutscher Wetterdienst', from: null, end: null, link: null, rank: 4, clear: false, band: true, nina: 'test', raw: { text: 'So sieht eine amtliche Warnung aus. Dieses Beispiel erscheint nur mit „eilband-test“ in der Adresse.', todo: 'Fenster und Türen schließen.<br/>Lose Gegenstände im Garten sichern.<br/>Informieren Sie sich im Radio.<br/>Notruf 110 und 112 nur im Notfall wählen.' } },
  { id: 'test|2', label: 'Eilmeldung', title: 'Beispiel: So sieht eine Eilmeldung der Tagesschau aus', text: 'Der Kurztext steht hier, der QR-Code führt zum Artikel.', todo: '', source: 'Tagesschau', from: null, end: null, link: 'https://www.tagesschau.de/', rank: 3 },
];

const ALERT_STYLE = `
*{box-sizing:border-box}
:host{all:initial;font-family:Inter,Roboto,system-ui,sans-serif}
.band{position:fixed;top:0;right:0;height:56px;display:flex;align-items:stretch;background:#B3261E;color:#fff;box-shadow:0 2px 10px rgba(0,0,0,.3);animation:in .3s ease-out}
@keyframes in{from{transform:translateY(-100%)}}
@media (prefers-reduced-motion:reduce){.band{animation:none}}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
button:focus-visible{outline:3px solid #fff;outline-offset:-4px}
.open{flex:1;min-width:0;display:flex;align-items:center;gap:14px;padding:0 16px;text-align:left}
.label{flex:none;background:#fff;color:#B3261E;font-size:15px;font-weight:700;border-radius:8px;padding:6px 10px}
.t{flex:1;min-width:0;font-size:19px;line-height:1.2;font-weight:600;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.m{flex:none;max-width:270px;font-size:14px;line-height:1.25;text-align:right}
.read{flex:none;padding:0 20px;font-size:16px;font-weight:600;background:rgba(0,0,0,.18)}
.shade{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:40px}
.sheet{width:820px;max-width:100%;max-height:100%;display:flex;flex-direction:column;background:#fff;color:#16202A;border-radius:18px;border-top:10px solid #B3261E;overflow:hidden}
.sheet[data-dark]{background:#182028;color:#E8EEF2}
.body{display:flex;gap:28px;padding:26px 30px 8px;overflow:auto}
.txt{flex:1;min-width:0;font-size:19px;line-height:1.45}
h2{margin:12px 0 6px;font-size:28px;line-height:1.2}
p{margin:12px 0;white-space:pre-line}
.src{font-size:16px;opacity:.75}
.side{flex:none;width:190px;font-size:15px;line-height:1.3;text-align:center}
.qr{width:190px;height:190px;border-radius:10px;display:block;margin-bottom:8px}
.sheet .label{background:#B3261E;color:#fff;display:inline-block}
.foot{display:flex;gap:12px;justify-content:flex-end;padding:16px 30px 24px}
.foot button{min-height:52px;padding:0 24px;font-size:18px;font-weight:600;border-radius:12px;border:2px solid currentColor}
.foot .read{background:#B3261E;border-color:#B3261E;color:#fff}
${WARN_STYLE}`;

function startAlert(win, qr) {
  if (win.__haNewsAlert) return;
  win.__haNewsAlert = true;
  const doc = win.document;
  const details = {}; // je Warnsensor { key, data }, damit jede Warnung nur einmal abgefragt wird
  let host = null;
  let root = null;
  let list = [];
  let at = 0;
  let turned = 0;
  let open = null;
  let wanted = null; // Warnsensor, den eine andere Karte zeigen möchte
  const areas = {}; // je Warnung { area, again }; area undefined = unterwegs, null = nicht abrufbar
  let shut = 0;
  let html = '';

  const load = (key) => {
    try { return JSON.parse(win.localStorage.getItem(key)); } catch (e) { return null; }
  };
  let read = load(ALERT_READ) || {};
  const e = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

  /** Einzelheiten einer Warnung; undefined, solange sie noch unterwegs sind. */
  const detail = (hass, id) => {
    const a = hass.states[id].attributes || {};
    if (a.headline || !(hass.services && hass.services.nina && hass.services.nina.get_details)) return a;
    const key = a.id || hass.states[id].last_changed;
    const d = details[id];
    if (d && d.key === key && (d.data || Date.now() < d.again)) return d.data || d.last;
    const next = { key, data: null, last: undefined, again: Date.now() + 60000 };
    details[id] = next;
    hass.callService('nina', 'get_details', {}, { entity_id: id }, false, true)
      .then((r) => { next.data = (r && r.response && r.response[id]) || null; if (!next.data) next.last = a; })
      .catch(() => { next.last = a; }) // ohne Einzelheiten steht wenigstens „Amtliche Warnung“ da
      .then(() => tick());
    return d && d.key === key ? d.last : undefined;
  };

  /** Gebiet einer Warnung über Home Assistant; undefined, solange es noch unterwegs ist. */
  const areaOf = (hass, id) => {
    const had = areas[id];
    if (had && (had.area || Date.now() < had.again)) return had.area;
    const next = { area: had ? null : undefined, again: Date.now() + 60000 };
    areas[id] = next;
    hass.callService('rest_command', AREA_ACTION, { id }, undefined, false, true)
      .then((r) => { next.area = readArea(r && r.response && r.response.content); })
      .catch(() => { next.area = null; })
      .then(() => tick());
    return next.area;
  };
  /** Das Fenster mit Karte gibt es nur mit eingerichtetem rest_command und genug Platz, sonst bleibt das einfache Blatt. */
  const hasMap = (hass, a) => !!(a && a.nina && win.innerWidth >= MIN_WIDTH && (a.nina === 'test' || (hass.services && hass.services.rest_command && hass.services.rest_command[AREA_ACTION])));

  const show = (hass, a) => {
    open = a;
    shut = Date.now() + (hasMap(hass, a) ? WINDOW_FOR : SHEET_FOR);
  };

  const done = (a) => {
    const now = Date.now();
    read = Object.fromEntries(Object.entries({ ...read, [a.id]: now }).filter(([, t]) => now - t < READ_FOR));
    try { win.localStorage.setItem(ALERT_READ, JSON.stringify(read)); } catch (x) { /* gilt dann bis zum Neuladen */ }
    open = null;
    tick();
  };

  /** Das Band lässt die Seitenleiste frei, damit man die Ansicht weiter wechseln kann. */
  const left = () => {
    const ha = doc.querySelector('home-assistant');
    const main = ha && ha.shadowRoot && ha.shadowRoot.querySelector('home-assistant-main');
    const panel = main && main.shadowRoot && main.shadowRoot.querySelector('partial-panel-resolver');
    const x = panel ? panel.getBoundingClientRect().left : 0;
    return x > 0 && x < win.innerWidth / 2 ? Math.round(x) : 0;
  };

  /** Uhr im Warnfenster, getrennt vom Rest: sonst spränge beim Lesen jede Minute der Text zurück. */
  const setClock = (now) => {
    const box = root.querySelector('.clk');
    if (!box) return;
    const d = new Date(now);
    const t = [`${two(d.getHours())}:${two(d.getMinutes())}`, d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })];
    [...box.children].forEach((x, i) => { if (x.textContent !== t[i]) x.textContent = t[i]; });
  };

  const paint = (hass) => {
    const a = list[at];
    if (!a && !open) {
      if (host) host.remove();
      host = null;
      html = '';
      return;
    }
    if (!host) {
      host = doc.createElement('div');
      host.id = 'ha-news-eilband';
      host.style.cssText = 'position:fixed;z-index:2147483000;top:0;left:0'; // unter der Nacht-Ebene von ha-sysinfo-card
      root = host.attachShadow({ mode: 'open' });
      root.addEventListener('click', (ev) => {
        const el = ev.target;
        const act = el.closest && el.closest('[data-do]');
        if (act) {
          if (act.dataset.do === 'open') { const ha = doc.querySelector('home-assistant'); show(ha.hass, list[at]); tick(); }
          else if (act.dataset.do === 'read') { const x = open || list[at]; if (x) done(x); }
          else { open = null; tick(); }
        } else if (el.classList && el.classList.contains('shade')) { open = null; tick(); }
      });
      root.addEventListener('pointerdown', () => { if (open) shut = Math.max(shut, Date.now() + SHEET_FOR); });
      root.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && open) { open = null; tick(); } });
      doc.body.appendChild(host);
    }
    const now = Date.now();
    let next = `<style>${ALERT_STYLE}</style>`;
    if (a) {
      next += `<div class="band" role="alert" style="left:${left()}px"><button class="open" data-do="open"><span class="label">${e(a.label)}</span><span class="t">${e(a.title)}</span><span class="m">${e(alertMeta(a, now))}${list.length > 1 ? `<br>${at + 1} von ${list.length}` : ''}</span></button><button class="read" data-do="read">Gelesen</button></div>`;
    }
    if (hasMap(hass, open)) {
      const memo = load(ALERT_PLACES) || {};
      const places = readPlaces(hass, memo.places, memo.persons);
      const test = open.nina === 'test';
      const area = test ? (places[0] ? [exampleArea(places[0])] : null) : areaOf(hass, open.nina);
      next += warnWindow(open, area, places, {
        e, meta: alertMeta(open, now), code: open.link ? qr(open.link) : '', dark: !!(hass.themes && hass.themes.darkMode), note: test ? 'Beispiel, keine echte Warnung' : '', scale: Math.min(win.innerWidth / 1280, win.innerHeight / 1024),
      });
    } else if (open) {
      const code = open.link ? qr(open.link) : '';
      const dark = hass && hass.themes && hass.themes.darkMode;
      next += `<div class="shade"><div class="sheet" role="dialog" aria-modal="true" aria-label="${e(open.title)}"${dark ? ' data-dark' : ''}><div class="body"><div class="txt"><span class="label">${e(open.label)}</span><h2>${e(open.title)}</h2><div class="src">${e(alertMeta(open, now))}</div>${open.text ? `<p>${e(open.text)}</p>` : ''}${open.todo ? `<p><b>Was tun:</b> ${e(open.todo)}</p>` : ''}</div>${code ? `<div class="side">${code}Mehr am Handy lesen</div>` : ''}</div><div class="foot"><button data-do="close">Schließen</button><button class="read" data-do="read">Gelesen</button></div></div></div>`;
    }
    if (next === html) { setClock(now); return; }
    const was = root.querySelector('.shade');
    const slide = !root.querySelector('.band');
    html = next;
    root.innerHTML = next;
    const band = root.querySelector('.band');
    if (band && !slide) band.style.animation = 'none'; // nur beim ersten Erscheinen hereinfahren
    setClock(now);
    if (open && !was) root.querySelector('[data-do="close"]').focus({ preventScroll: true });
  };

  function tick() {
    const ha = doc.querySelector('home-assistant');
    const hass = ha && ha.hass;
    if (!hass || !hass.states) return;
    const now = Date.now();
    const test = win.location.search.includes(ALERT_TEST);
    let all = test ? [...EXAMPLE] : [];
    let wait = false;
    if (win.innerWidth >= MIN_WIDTH && (test || !load(ALERT_OFF))) {
      for (const id of ninaSensors(hass)) {
        const d = detail(hass, id);
        if (d === undefined) wait = true;
        else all.push(readWarning(d, now));
      }
      all.push(...readBreaking(hass, now));
    } else all = [];
    if (wait && list.length) return; // kein Flackern, während die Einzelheiten einer Verlängerung laden
    const id = list[at] && list[at].id;
    list = pickAlerts(all.filter(Boolean), read, now);
    const same = list.findIndex((a) => a.id === id);
    if (same < 0) { at = 0; turned = now; }
    else if (now - turned >= TURN && !open) { at = (same + 1) % list.length; turned = now; }
    else at = same;
    if (wanted) {
      const s = hass.states[wanted];
      const d = s && s.state === 'on' ? detail(hass, wanted) : null;
      if (d !== undefined) { if (d) show(hass, readWarning(d, now, true)); wanted = null; }
    }
    if (open && now > shut) open = null;
    paint(hass);
  }

  win.addEventListener(OPEN_EVENT, (ev) => { wanted = (ev.detail && ev.detail.entity_id) || null; tick(); });
  win.setInterval(tick, 1000);
  tick();
}


const VERSION = '0.6.2';
const DESIGN_W = 1280;
const DESIGN_H = 1024;
const CLOSE_AFTER = 90000; // Meldung schließt sich von selbst, das Panel hängt im Flur

const STORE = 'ha-news-card';
const YT = 'https://www.youtube.com';
const HOLD_FOR = 60000; // nach dem Blättern von Hand bleibt die Kachel so lange stehen
const SWIPE = 20; // so viele Pixel zur Seite gelten als Wischen, weniger als Tippen
const NOTE_FOR = 8000; // so lange steht „Nichts Neues“ im Knopf
let checked = 0; // letzter gelungener Abruf; gilt für alle Karten der Seite, auch nach dem Wechsel der Ansicht

const P = {
  again: '<path d="M20 11a8 8 0 0 0-14.3-4L3.5 9.5M4 13a8 8 0 0 0 14.3 4l2.2-2.5"/><path d="M3.5 4.5v5h5M20.5 19.5v-5h-5"/>',
  news: '<path d="M4 5h13v13a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v9a2 2 0 0 1-2 2"/><path d="M7.5 9h6M7.5 12.5h6M7.5 16h4"/>',
  way: '<path d="M8 3 5 21M16 3l3 18M12 4v3M12 11v3M12 18v3"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><path d="m4 17 5-4 3 2.5 4-4.5 4 4"/>',
  live: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="m8 2.5 4 4 4-4M10.5 11v5l4-2.5z"/>',
  loud: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  prev: '<path d="m14.5 6-6 6 6 6"/>',
  next: '<path d="m9.5 6 6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const ic = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[name]}</svg>`;
const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** QR-Code als SVG mit weißem Rand, damit ihn die Kamera auch im dunklen Design erkennt. */
function qr(text) {
  try {
    const q = qrcode(0, 'L');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return `<svg class="qr" viewBox="-4 -4 ${n + 8} ${n + 8}" shape-rendering="crispEdges" role="img" aria-label="QR-Code zum Artikel"><path fill="#fff" d="M-4-4h${n + 8}v${n + 8}h-${n + 8}z"/><path fill="#000" d="${d}"/></svg>`;
  } catch (e) {
    return ''; // Adresse zu lang für einen QR-Code
  }
}

const STYLE = `
:host{display:block;position:relative;overflow:hidden;box-sizing:border-box;font-family:Inter,Roboto,system-ui,sans-serif;background:var(--bg);
  --bg:#F2F4F6;--card:#FFFFFF;--inner:#EEF1F4;--line:#D9DFE5;--text:#16202A;--muted:#55626E;--border:#B5C0CA;--accent:#F2B544}
:host([data-theme="dark"]){--bg:#0F1418;--card:#182028;--inner:#1F2933;--line:#26313B;--text:#E8EEF2;--muted:#9AA8B4;--border:#33414D}
*{box-sizing:border-box;margin:0}
.stage{position:absolute;left:0;top:0;width:${DESIGN_W}px;height:${DESIGN_H}px;transform-origin:0 0;padding:16px;display:grid;gap:12px;
  grid-template-columns:978px 258px;grid-template-rows:96px 272px 600px;background:var(--bg);color:var(--text);font-size:15px;line-height:1.35}
.flat{display:contents}
.stage.noway{grid-template-rows:96px 884px}
.stage.am{grid-template-rows:96px 437px 200px 223px}
.stage.am.noway{grid-template-rows:96px 437px 435px}
.c{background:var(--card);border-radius:12px;padding:18px 20px;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden}
svg.i{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;border:0;background:none;padding:0;text-align:left;min-width:0;min-height:0}
button:focus-visible{outline:3px solid var(--text);outline-offset:2px}
.num{font-variant-numeric:tabular-nums}

.head{grid-column:1/3;flex-direction:row;align-items:center;gap:12px;padding:14px 22px}
.head .ico{width:52px;height:52px;border-radius:12px;background:var(--inner);display:grid;place-items:center;flex:none}
.head .ico svg{width:30px;height:30px}
.head .t{flex:1;min-width:0;line-height:1.3}
.head .t b{font-size:26px;font-weight:700;display:block}
.head .t span{font-size:15px;font-weight:600;display:block;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.again{height:46px;padding:0 16px 0 12px;border:1px solid var(--border);border-radius:10px;font-size:15px;font-weight:600;display:flex;align-items:center;gap:10px;flex:none;margin-right:10px}
.again.on svg{animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.again.on svg{animation:none;opacity:.5}}
.tv{height:46px;padding:0 16px 0 12px;border:1px solid var(--border);border-radius:10px;font-size:15px;font-weight:600;display:flex;align-items:center;gap:9px;flex:none}
.tv.on{background:var(--text);border-color:var(--text);color:var(--card)}
.head .clock{text-align:right;flex:none;line-height:1.3}
.head .clock b{font-size:34px;font-weight:700;display:block;line-height:1}
.head .clock span{font-size:13px;color:var(--muted)}

h3{font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted);display:flex;align-items:center;gap:9px;margin-bottom:14px;flex:none}
h3 i{width:26px;height:26px;border-radius:8px;background:var(--accent);color:#16202A;display:grid;place-items:center}
h3 i svg{width:17px;height:17px;stroke-width:2.2}
.src{font-size:13px;color:var(--muted);margin-top:auto;padding-top:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none}
.src em{font-style:normal;font-weight:700;border:1px solid var(--border);border-radius:5px;padding:0 5px;margin-left:6px}
.src strong{font-weight:700;background:var(--text);color:var(--card);border-radius:5px;padding:1px 6px;margin-right:7px}
.h,.p{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:break-word;flex:none}
.h{font-weight:700;-webkit-line-clamp:var(--n,2)}
.p{color:var(--muted);-webkit-line-clamp:var(--n,2)}

.way{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:12px;flex:1;min-height:0}
.w{background:var(--inner);border-radius:10px;padding:14px 16px;display:flex;flex-direction:column}
.w .h{font-size:19px;line-height:1.25;--n:3}.w .p{margin-top:6px;--n:3}
.reg,.day{grid-template-rows:minmax(0,1fr)}
.reg{display:grid;grid-template-columns:430px minmax(0,1fr);gap:26px;flex:1;min-height:0}
.lead{display:flex;flex-direction:column}
.ph{border-radius:10px;background:var(--inner);display:grid;place-items:center;color:var(--muted);overflow:hidden;flex:none;width:100%}
.ph svg{width:44px;height:44px}
.ph img{width:100%;height:100%;object-fit:cover;object-position:50% 30%;display:block}
.lead .ph{height:262px}.noway .lead .ph{height:430px}
.lead .h{font-size:26px;line-height:1.2;margin-top:16px;--n:4}.lead .p{font-size:16px;margin-top:10px;--n:3}
.noway .lead .p{--n:7}
.reg.live{grid-template-columns:560px minmax(0,1fr);gap:24px}
.watch{display:flex;flex-direction:column;min-width:0;min-height:0}
.slot{height:315px;border-radius:10px;background:#000;flex:none}
.bar{display:flex;gap:10px;margin:10px 0 14px;flex:none}
.live .lead .h{font-size:22px;margin-top:0;--n:2}.live .lead .p{margin-top:6px;--n:1}
.live .lead{flex:1;min-height:0;width:100%}
.noway .live .lead .h{font-size:28px;--n:4}.noway .live .lead .p{margin-top:10px;--n:7}
.live .n .h{font-size:17px;--n:3}.live .n .p{display:none}
.player{position:absolute;border:0;border-radius:10px;background:#000}
.day{display:grid;grid-template-columns:minmax(0,1fr) 560px;gap:24px;flex:1;min-height:0}
.day .n{flex-direction:row;gap:12px;align-items:flex-start;padding:5px 0}
.day .n:first-child{padding-top:0}
.day .n>b{font-size:22px;line-height:1.1;width:18px;flex:none;color:var(--muted)}
.day .n>span{min-width:0;display:flex;flex-direction:column}
.day .n .h{font-size:17px;line-height:1.25;--n:2}.day .n .p{display:none}.day .n .src{margin:0;padding-top:4px}
.poster{flex:1;background:var(--inner);border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;position:relative;overflow:hidden}
.poster svg{width:84px;height:84px;padding:20px;border-radius:50%;background:var(--text);color:var(--card);fill:currentColor}
.poster b{font-size:24px}.poster span{color:var(--muted);font-size:15px}
.day .ph{flex:1}
.day .bar{margin-bottom:0}
.am .w{padding:12px 14px}.am .w .h{font-size:17px;--n:2}.am .w .p{--n:1;font-size:14px;margin-top:4px}
.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(max-content,1fr);gap:0 26px;flex:1;min-height:0}
.two .n{padding:8px 0}.two .n:nth-child(-n+2){border:0;padding-top:0}
.two .n .h{font-size:17px;--n:2}.two .n .p{display:none}
.am.noway .two .n .h{font-size:18px}.am.noway .two .n .p{display:-webkit-box;--n:1}
h3 .pager{margin:-14px -14px -14px auto;display:flex;align-items:center}
h3 .dots{display:flex;gap:5px;margin:0 -8px;padding:18px 0;cursor:pointer}
.dots u{width:7px;height:7px;border-radius:50%;background:var(--border)}.dots u.on{background:var(--text)}
.list{display:grid;grid-auto-rows:minmax(max-content,1fr);min-height:0}
.n{display:flex;flex-direction:column;padding:7px 0;border-top:1px solid var(--line);width:100%}
.n:first-child{border:0;padding-top:0}
.n .h{font-size:18px;line-height:1.28}.n .p{margin-top:4px;font-size:14.5px;--n:2}.n .src{padding-top:5px}
.noway .n .p{--n:1}
.side{grid-column:2;grid-row:2/-1;display:grid;grid-auto-rows:minmax(0,1fr);gap:12px;min-height:0}
.side button{display:flex;flex-direction:column;flex:1}
.side .go{flex:none;width:44px;height:44px;align-items:center;justify-content:center;color:var(--muted)}.go .i{width:20px;height:20px}
.side .c{touch-action:pan-y}
.side .ph{height:122px;margin-bottom:12px}
.side .h{font-size:19px;line-height:1.25;--n:5}.side .p{margin-top:8px;font-size:14px;--n:3}
.empty{flex:1;display:grid;place-items:center;text-align:center;color:var(--muted);padding:12px}

.veil{position:absolute;inset:0;background:rgba(15,20,24,.55);display:grid;place-items:center}
.sheet{width:880px;max-height:900px;background:var(--card);border-radius:12px;padding:28px 32px;display:flex;flex-direction:column;overflow:hidden}
.sheet .ph{height:360px;margin-bottom:22px}
.sheet h2{font-size:34px;line-height:1.2;text-wrap:balance}
.sheet p{font-size:21px;line-height:1.45;margin-top:14px;overflow-y:auto}
.sheet:has(.qr) .ph{height:300px}
.sheet .q{display:flex;gap:26px;align-items:flex-start;margin-top:14px;min-height:0}
.sheet .q p{flex:1;margin:0;max-height:300px}
.more{flex:none;width:230px;margin-left:auto;text-align:center;font-size:15px;font-weight:600}
.qr{width:230px;height:230px;border-radius:10px;display:block;margin-bottom:8px}
.sheet .f{display:flex;align-items:center;gap:16px;margin-top:22px}
.sheet .src{font-size:16px;margin:0;padding:0;flex:1}
.x{height:52px;padding:0 20px 0 14px;border:1px solid var(--border);border-radius:10px;font-size:17px;font-weight:700;display:flex;align-items:center;gap:8px}
`;

class HaNewsCard extends HTMLElement {
  setConfig(config) {
    const c = { theme: 'light', title: 'Nachrichten', region_title: 'Region', national_title: 'Deutschland', world_title: 'Welt', way_title: 'Für unterwegs', near: [], way_words: [], hide: [], quiet: true, refresh: 10, live_minutes: 120, sound: true, rotate: 25, way_hours: 24, far: [], morning: '06:00-09:00', morning_title: 'Das Wichtigste', brief_title: 'Tagesschau in 100 Sekunden', brief_button: '100 Sekunden', ...(config || {}) };
    this._alert = c.alert !== false;
    this._warnFor = JSON.stringify({ places: [].concat(c.alert_places || []), persons: Array.isArray(c.alert_persons) ? c.alert_persons : null });
    this._pages = []; // je Kachel rechts: welche Meldung gerade dran ist
    this._region = readFeeds(c.region, 'region');
    this._side = [
      { title: c.national_title, feeds: readFeeds(c.national, 'national') },
      { title: c.world_title, feeds: readFeeds(c.world, 'world') },
    ].filter((s) => s.feeds.length);
    if (!this._region.length) throw new Error('ha-news-card: Unter "region" mindestens einen Feed eintragen (entity: sensor.…)');
    const every = Number(c.refresh);
    if (!(every >= 0)) throw new Error('ha-news-card: "refresh" ist eine Zahl in Minuten, 0 schaltet das automatische Abrufen ab');
    this._every = every ? Math.max(5, every) * 60000 : 0;
    this._brief = readFeeds(c.brief, 'brief')[0] || null;
    // Das Kurzvideo ist ein Sender wie die anderen, nur kommt es aus einem Feed statt von YouTube.
    this._channels = [...readLive(c.live), ...(this._brief ? [{ name: String(c.brief_button), brief: true }] : [])];
    const pos = (k) => {
      const n = Number(c[k]);
      if (!(n >= 0)) throw new Error(`ha-news-card: "${k}" ist eine Zahl ab 0`);
      return n;
    };
    this._turn = pos('rotate') ? Math.max(5, pos('rotate')) * 1000 : 0;
    this._wayHours = pos('way_hours');
    this._morning = readMorning(c.morning);
    const stop = Number(c.live_minutes);
    if (!(stop >= 0)) throw new Error('ha-news-card: "live_minutes" ist eine Zahl in Minuten, 0 lässt den Livestream ohne Ende laufen');
    this._liveFor = stop * 60000;
    this._watchLive(null);
    this._config = c;
    this._broken = this._broken || new Set();
    this._seen = null;
    this._open = null;
    this._queue();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    if (this.isConnected && !this._root) this._build();
    const feeds = this._feeds();
    const seen = [!!(hass && hass.themes && hass.themes.darkMode), ...feeds.map((f) => hass && hass.states && hass.states[f.entity])];
    if (!this._seen || seen.some((s, i) => s !== this._seen[i])) {
      this._seen = seen;
      this._queue();
    }
    this._auto();
  }

  _feeds() {
    return [...this._region, ...this._side.flatMap((s) => s.feeds), ...(this._brief ? [this._brief] : [])];
  }

  getCardSize() {
    return 12;
  }

  _now() {
    return new Date();
  }

  connectedCallback() {
    if (this._config && !this._root) this._build();
    clearInterval(this._tick);
    this._tick = setInterval(() => this._onTick(), 1000);
    if (this._root && !this._ro) this._watch();
    // Das Eilband läuft ohne die Karte weiter, deshalb merkt sich das Gerät, ob es aus sein soll.
    try {
      if (this._alert) localStorage.removeItem(ALERT_OFF);
      else localStorage.setItem(ALERT_OFF, '1');
      localStorage.setItem(ALERT_PLACES, this._warnFor);
    } catch (e) { /* kein Speicher: dann bleibt das Band an */ }
    this._heard = this._heard || ((ev) => this._hear(ev));
    window.addEventListener('message', this._heard);
    this._queue();
  }

  disconnectedCallback() {
    clearInterval(this._tick);
    if (this._ro) this._ro.disconnect();
    this._ro = null;
    window.removeEventListener('message', this._heard);
    this._watchLive(null); // beim Wechsel der Ansicht soll nichts im Hintergrund weiterlaufen
  }

  /** Livestream oder Kurzvideo starten (Nummer des Senders) oder mit null beenden. Der Stream startet stumm, er soll nebenher laufen. */
  _watchLive(n) {
    if (this._player) this._player.remove();
    this._player = null;
    this._live = n;
    this._muted = true;
    if (n !== null && this._channels[n].brief) this._playBrief();
    else if (n !== null) {
      const f = document.createElement('iframe');
      f.className = 'player';
      f.title = `${this._channels[n].name} live`;
      f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      f.allowFullscreen = true;
      // Home Assistant verbietet den Referrer, ohne ihn zeigt YouTube nur „Fehler 153“.
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.addEventListener('load', () => this._tell({ event: 'listening', id: 1, channel: 'widget' }));
      f.src = liveUrl(this._channels[n], location.origin, this._config.sound === false);
      this._player = f;
      this._liveEnd = this._liveFor ? this._now().getTime() + this._liveFor : Infinity;
    }
    this._queue();
  }

  /** Neueste Folge aus dem Feed `brief`: { media, t } oder null. */
  _latest() {
    if (!this._brief) return null;
    const got = collect(this._hass && this._hass.states, [this._brief], { quiet: false }).items.filter((i) => i.media);
    return got.sort((a, b) => (b.t || 0) - (a.t || 0) || a.order - b.order)[0] || null;
  }

  _playBrief() {
    const i = this._latest();
    if (!i) {
      this._live = null;
      return;
    }
    const v = document.createElement('video');
    v.className = 'player';
    v.controls = true;
    v.playsInline = true;
    v.src = i.media;
    const mine = (f) => () => this._player === v && f();
    v.addEventListener('ended', mine(() => this._watchLive(null)));
    v.addEventListener('error', mine(() => {
      const now = this._now().getTime();
      this._note = { start: now, text: 'Video lädt nicht', until: now + NOTE_FOR };
      this._watchLive(null);
    }));
    v.addEventListener('volumechange', mine(() => {
      this._muted = v.muted;
      this._queue();
    }));
    this._player = v;
    this._muted = this._config.sound === false;
    v.muted = this._muted;
    this._liveEnd = Infinity;
    // Mit Ton erlaubt der Browser das nur nach einem Antippen, sonst stumm weiter.
    v.play().catch(mine(() => {
      if (v.error) return;
      v.muted = true;
      v.play().catch(() => {});
    }));
  }

  _tell(msg) {
    if (this._player && this._player.contentWindow) this._player.contentWindow.postMessage(JSON.stringify(msg), YT);
  }

  /** YouTube meldet, ob der Ton an ist, auch wenn er im Player selbst umgeschaltet wurde. */
  _hear(ev) {
    if (!this._player || ev.origin !== YT || ev.source !== this._player.contentWindow) return;
    let info;
    try {
      info = JSON.parse(ev.data).info;
    } catch (e) {
      return;
    }
    if (!info || typeof info.muted !== 'boolean' || info.muted === this._muted) return;
    this._muted = info.muted;
    this._queue();
  }

  /** Der Player hängt neben dem neu gezeichneten Teil, sonst würde er jede Minute neu laden. */
  _place() {
    const slot = this._body.querySelector('.slot');
    const f = this._player;
    if (!f || !slot) return;
    f.style.cssText = `left:${slot.offsetLeft}px;top:${slot.offsetTop}px;width:${slot.offsetWidth}px;height:${slot.offsetHeight}px`;
    if (!f.isConnected) this._stage.insertBefore(f, this._over);
  }

  _watch() {
    if (typeof ResizeObserver === 'undefined') return;
    this._ro = new ResizeObserver(() => this._fit());
    this._ro.observe(this);
  }

  _build() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this.style.height = String(this._config.height || 'calc(100vh - var(--header-height, 56px))');
    this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="stage" id="stage" lang="de"><div id="body" class="flat"></div><div id="side" class="side"></div><div id="over" class="flat"></div></div>`;
    this._root = this.shadowRoot;
    this._stage = this._root.getElementById('stage');
    this._body = this._root.getElementById('body');
    this._right = this._root.getElementById('side');
    this._over = this._root.getElementById('over');
    this._root.addEventListener('click', (ev) => this._onClick(ev));
    // Wischen auf Deutschland und Welt blättert. Auf der Wurzel lauschen, denn die Kachel kann mittendrin neu gezeichnet werden.
    this._root.addEventListener('pointerdown', (ev) => {
      const tile = ev.composedPath().find((n) => n.dataset && n.dataset.side !== undefined);
      this._from = tile && ev.isPrimary ? { k: Number(tile.dataset.side), x: ev.clientX, y: ev.clientY } : null;
    });
    this._root.addEventListener('pointerup', (ev) => {
      const f = this._from;
      this._from = null;
      if (!f || !ev.isPrimary) return;
      const x = ev.clientX - f.x;
      if (Math.abs(x) < SWIPE || Math.abs(x) < 1.5 * Math.abs(ev.clientY - f.y)) return;
      this._swiped = performance.now();
      this._page(f.k, x < 0 ? 1 : -1);
    });
    this._root.addEventListener('pointercancel', () => { this._from = null; });
    this._right.addEventListener('dragstart', (ev) => ev.preventDefault()); // sonst zieht die Maus das Bild statt zu wischen
    this._root.addEventListener('keydown', (ev) => ev.key === 'Escape' && this._show(null));
    // Fehler beim Bild steigen nicht auf, deshalb in der Fangphase lauschen.
    this._root.addEventListener('error', (ev) => {
      if (ev.target.tagName !== 'IMG') return;
      this._broken.add(ev.target.getAttribute('src'));
      this._queue();
    }, true);
    this._watch();
    this._queue();
  }

  /** Die Entwurfsfläche 1280 × 1024 als Ganzes auf die verfügbare Größe skalieren und mittig setzen. */
  _fit() {
    const w = this.clientWidth;
    const h = this.clientHeight;
    if (!w || !h || !this._stage) return;
    const k = Math.min(w / DESIGN_W, h / DESIGN_H);
    this._stage.style.transform = `translate(${Math.max(0, (w - DESIGN_W * k) / 2)}px, ${Math.max(0, (h - DESIGN_H * k) / 2)}px) scale(${k})`;
  }

  _queue() {
    if (this._raf || !this._root) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = null;
      try {
        this._render();
      } catch (e) {
        console.error('ha-news-card:', e);
      }
    });
  }

  _onTick() {
    if (!this._root) return;
    const now = this._now().getTime();
    if (this._open && now > this._until) this._show(null);
    if (this._player && now > this._liveEnd) this._watchLive(null);
    if (this._note) this._status();
    this._auto();
    const minute = Math.floor(now / 60000);
    // Deutschland und Welt wechseln versetzt, damit nicht beide Kacheln zugleich springen.
    const turn = this._turn && !this._open ? Math.floor((now * 2) / this._turn) : this._turned;
    if (minute !== this._minute || turn !== this._turned) {
      this._minute = minute;
      this._turned = turn;
      this._queue();
    }
  }

  /** Beim Öffnen und danach alle `refresh` Minuten abrufen, solange die Karte zu sehen ist. */
  _auto() {
    if (!this._every || !this._root || !this.isConnected || document.hidden) return;
    const now = this._now().getTime();
    if (now - Math.max(checked, this._tried || 0) >= this._every) this._check(false);
  }

  /** Feedparser bitten, die Feeds jetzt zu laden. Home Assistant antwortet erst, wenn das erledigt ist. */
  async _check(byHand) {
    if (this._busy) return;
    const hass = this._hass;
    const ids = this._feeds().map((f) => f.entity).filter((id) => hass && hass.states && hass.states[id]);
    if (!ids.length || typeof hass.callService !== 'function') return;
    const start = this._now().getTime();
    this._busy = true;
    this._tried = start;
    this._note = null;
    this._status();
    let ok = true;
    try {
      await hass.callService('homeassistant', 'update_entity', { entity_id: [...new Set(ids)] });
      checked = this._now().getTime();
      await new Promise((done) => setTimeout(done, 600)); // die neuen Zustände kommen kurz nach der Antwort
    } catch (e) {
      ok = false;
      console.warn('ha-news-card: Abruf fehlgeschlagen', e);
    }
    this._busy = false;
    if (byHand) {
      this._note = { start, ok, until: this._now().getTime() + NOTE_FOR };
    }
    this._queue();
  }

  /** Beschriftung des Knopfs, ohne die Meldungen neu zu zeichnen. */
  _status() {
    const b = this._root && this._root.getElementById('again');
    if (!b) return;
    const now = this._now().getTime();
    if (this._note && now > this._note.until) this._note = null;
    const t = new Date(checked);
    let text = checked ? `Stand ${two(t.getHours())}:${two(t.getMinutes())}` : 'Aktualisieren';
    if (this._busy) text = 'Suche Neues …';
    else if (this._note && this._note.text) text = this._note.text;
    else if (this._note && !this._note.ok) text = 'Abruf fehlgeschlagen';
    else if (this._note) {
      const n = (this._shown || []).filter((i) => isNew(this._mem, i, now, this._note.start)).length;
      text = n ? `${n} ${n === 1 ? 'neue Meldung' : 'neue Meldungen'}` : 'Nichts Neues';
    }
    b.classList.toggle('on', !!this._busy);
    const s = b.querySelector('span');
    if (s.textContent !== text) s.textContent = text;
  }

  _remember(items, now) {
    if (this._mem === undefined) {
      try {
        this._mem = JSON.parse(localStorage.getItem(STORE));
      } catch (e) {
        this._mem = null;
      }
    }
    const next = remember(this._mem, items, now);
    if (next === this._mem) return;
    this._mem = next;
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch (e) { /* ohne Speicher gelten die Marken nur bis zum Neuladen */ }
  }

  _onClick(ev) {
    if (performance.now() - (this._swiped || -1000) < 400) return; // der Klick am Ende eines Wischens öffnet nichts
    const path = ev.composedPath();
    const go = path.find((n) => n.dataset && n.dataset.go);
    if (go) {
      const [k, step] = go.dataset.go.split(',').map(Number);
      this._page(k, step);
      return;
    }
    if (path.some((n) => n.id === 'again')) {
      this._check(true);
      return;
    }
    const tv = path.find((n) => n.dataset && n.dataset.tv !== undefined);
    if (tv) {
      const n = Number(tv.dataset.tv);
      this._watchLive(n === this._live ? null : n);
      return;
    }
    if (path.some((n) => n.id === 'sound')) {
      this._muted = !this._muted;
      if (this._player instanceof HTMLVideoElement) this._player.muted = this._muted;
      else this._tell({ event: 'command', func: this._muted ? 'mute' : 'unMute', args: [] });
      this._queue();
      return;
    }
    const b = path.find((n) => n.dataset && n.dataset.i !== undefined);
    if (b) {
      this._show(this._items[Number(b.dataset.i)] || null);
    } else if (this._open && (path.some((n) => n.id === 'close') || !path.some((n) => n.id === 'sheet'))) {
      this._show(null);
    }
  }

  /** Kachel k (Deutschland, Welt) von Hand weiter- oder zurückblättern. */
  _page(k, step) {
    const p = this._pages[k];
    if (!p || p.n < 2) return;
    p.at += step;
    p.hold = this._now().getTime() + HOLD_FOR;
    this._flip = { k, step };
    this._queue();
  }

  _show(item) {
    if (!item && !this._open) return;
    this._open = item;
    this._until = this._now().getTime() + CLOSE_AFTER;
    this._queue();
  }

  _photo(i, always) {
    const ok = i.image && !this._broken.has(i.image);
    if (!ok && !always) return '';
    return `<div class="ph">${ok ? `<img src="${esc(i.image)}" alt="" referrerpolicy="no-referrer">` : ic('photo')}</div>`;
  }

  _src(i, now) {
    return `<div class="src">${isNew(this._mem, i, now) ? '<strong>Neu</strong>' : ''}${esc([i.source, ago(i.t, now)].filter(Boolean).join(', '))}${i.paid ? `<em>${esc(i.paid)}</em>` : ''}</div>`;
  }

  _item(i, cls, photo, now) {
    const n = this._items.push(i) - 1;
    return `<button class="${cls}" data-i="${n}">${photo}<span class="h">${esc(i.title)}</span>${i.text ? `<span class="p">${esc(i.text)}</span>` : ''}${this._src(i, now)}</button>`;
  }

  /** Lange Texte kürzen, bis alles Platz hat: zuerst beim höchsten Eintrag den Anreißer, dann die Überschrift. Die Quelle bleibt immer stehen. */
  _trim() {
    const lines = (e) => Math.round(e.offsetHeight / parseFloat(getComputedStyle(e).lineHeight));
    for (const box of this._stage.querySelectorAll('.list,.two,.w,.lead,.side button[data-i]')) {
      const items = box.matches('button') ? [box] : [...box.children];
      for (let guard = 60; guard && box.scrollHeight > box.clientHeight + 1; guard--) {
        const texts = (sel, min) => items.map((e) => e.querySelector(sel)).filter((e) => e && lines(e) > min);
        const size = (e) => [...e.closest('button').querySelectorAll('.h,.p')].reduce((sum, x) => sum + x.offsetHeight, 0);
        const from = texts('.p', 0).length ? texts('.p', 0) : texts('.h', 1);
        if (!from.length) break;
        const e = from.reduce((a, b) => (size(b) >= size(a) ? b : a));
        const n = lines(e) - 1;
        if (n) e.style.setProperty('--n', n);
        else e.style.display = 'none';
      }
    }
  }

  _render() {
    const c = this._config;
    const d = this._now();
    const now = d.getTime();
    const states = this._hass && this._hass.states;
    const dark = c.theme === 'dark' || (c.theme === 'auto' && !!(this._hass && this._hass.themes && this._hass.themes.darkMode));
    this.dataset.theme = dark ? 'dark' : 'light';
    const opts = { hide: [].concat(c.hide), quiet: c.quiet !== false };

    const reg = collect(states, this._region, opts);
    const am = isMorning(this._morning, d);
    const r = region(reg.items, { now, near: [].concat(c.near), far: [].concat(c.far), way: [].concat(c.way_words), wayHours: this._wayHours, count: am ? 10 : 8 });
    const taken = [];
    const side = this._side.map((s) => {
      const got = collect(states, s.feeds, opts);
      const best = tops(got.items, { now, not: taken });
      taken.push(...best);
      return { ...s, down: got.down, items: got.items, best };
    });
    const rest = [r.lead, ...r.list].filter(Boolean);
    const five = am ? headlines(rest, side.map((s) => s.best)) : [];
    for (const [k, s] of side.entries()) {
      // Was morgens schon unter „Das Wichtigste“ steht, braucht die Kachel nicht noch einmal.
      const left = s.best.filter((i) => !five.includes(i));
      s.show = left.length ? left : s.best;
      const n = s.show.length;
      // Weiter geht es im Takt von der Meldung, die gerade zu sehen ist, auch nach dem Blättern von Hand.
      const p = this._pages[k] || (this._pages[k] = { at: 0 });
      const beat = this._turn && this._turned !== undefined ? Math.floor((this._turned + k) / 2) : null;
      if (p.beat !== undefined && p.beat !== null && beat !== p.beat && !(p.hold > now)) p.at += 1;
      p.beat = beat;
      p.n = n;
      p.at = n ? ((p.at % n) + n) % n : 0;
      s.at = p.at;
      s.item = s.show[s.at] || null;
    }
    this._remember([...reg.items, ...side.flatMap((s) => s.items)], now);
    const clip = this._latest();
    const noClip = this._brief && !clip ? [this._brief.name || String(c.brief_title)] : [];
    const down = [...new Set([...reg.down, ...side.flatMap((s) => s.down), ...noClip])];
    const count = r.road.length + (r.lead ? 1 : 0) + r.list.length;
    const line = down.length
      ? `Kein Empfang: ${down.join(', ')}`
      : `${count} ${count === 1 ? 'Meldung' : 'Meldungen'} aus der Region${r.road.length ? `, ${r.road.length} für unterwegs` : ''}`;

    this._items = [];
    this._shown = [...r.road, r.lead, ...r.list, ...side.flatMap((s) => s.best)].filter(Boolean);
    const empty = (names) => `<div class="empty">${names.length ? `Kein Empfang von ${esc([...new Set(names)].join(', '))}. Gibt es den Sensor in Home Assistant?` : 'Gerade keine Meldungen.'}</div>`;
    const way = r.road.length ? `<section class="c"><h3><i>${ic('way')}</i>${esc(c.way_title)}</h3><div class="way">${r.road.map((i) => this._item(i, 'w', '', now)).join('')}</div></section>` : '';
    const bar = this._player ? `<div class="bar">${c.sound === false ? '' : `<button class="tv" id="sound">${ic(this._muted ? 'mute' : 'loud')}${this._muted ? 'Ton einschalten' : 'Ton ausschalten'}</button>`}<button class="tv" data-tv="${this._live}">${ic('close')}Beenden</button></div>` : '';
    const live = this._player ? `<div class="reg live"><div class="watch"><div class="slot"></div>${bar}${r.lead ? this._item(r.lead, 'lead', '', now) : empty(reg.down)}</div><div class="list">${r.list.map((i) => this._item(i, 'n', '', now)).join('')}</div></div>` : '';
    const main = live || (r.lead
      ? `<div class="reg">${this._item(r.lead, 'lead', this._photo(r.lead, true), now)}<div class="list">${r.list.map((i) => this._item(i, 'n', '', now)).join('')}</div></div>`
      : empty(reg.down));
    let news = `<section class="c"><h3>${esc(c.region_title)}</h3>${main}</section>`;
    if (am) {
      const n = this._channels.findIndex((s) => s.brief);
      const pic = five.find((i) => i.image && !this._broken.has(i.image));
      const idle = clip && n >= 0
        ? `<button class="poster" data-tv="${n}">${ic('play')}<b>${esc(c.brief_title)}</b><span>${esc(['Antippen zum Abspielen', clip.t ? ago(clip.t, now) : ''].filter(Boolean).join(', '))}</span></button>`
        : this._photo(pic || {}, true);
      const others = rest.filter((i) => !five.includes(i));
      this._items = [];
      const lines = five.map((i, k) => this._item(i, 'n', '', now).replace(/^(<button[^>]*>)([\s\S]*)(<\/button>)$/, `$1<b class="num">${k + 1}</b><span>$2</span>$3`)).join('');
      const first = `<section class="c"><h3>${esc(c.morning_title)}</h3><div class="day"><div class="list">${lines || empty(reg.down)}</div><div class="watch">${this._player ? `<div class="slot"></div>${bar}` : idle}</div></div></section>`;
      const road = r.road.length ? `<section class="c"><h3><i>${ic('way')}</i>${esc(c.way_title)}</h3><div class="way">${r.road.map((i) => this._item(i, 'w', '', now)).join('')}</div></section>` : '';
      news = `${first}${road}<section class="c"><h3>${esc(c.region_title)}</h3>${others.length ? `<div class="two">${others.slice(0, r.road.length ? 4 : 6).map((i) => this._item(i, 'n', '', now)).join('')}</div>` : empty([])}</section>`;
    } else news = `${way}${news}`;
    const go = (s, k, step, text) => `<button class="go" data-go="${k},${step}" aria-label="${esc(s.title)}: ${text} Meldung">${ic(step < 0 ? 'prev' : 'next')}</button>`;
    const right = side.map((s, k) => `<section class="c" data-side="${k}"><h3>${esc(s.title)}${s.show.length > 1 ? `<span class="pager">${go(s, k, -1, 'vorige')}<span class="dots" data-go="${k},1">${s.show.map((x, m) => `<u${m === s.at ? ' class="on"' : ''}></u>`).join('')}</span>${go(s, k, 1, 'nächste')}</span>` : ''}</h3>${s.item ? this._item(s.item, '', this._photo(s.item, false), now) : empty(s.down)}</section>`).join('');
    const o = this._open;
    const code = o && o.link ? qr(o.link) : '';
    const sheet = o ? `<div class="veil"><div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">${this._photo(o, false)}<h2>${esc(o.title)}</h2><div class="q">${o.text ? `<p>${esc(o.text)}</p>` : ''}${code ? `<div class="more">${code}Weiterlesen am Handy</div>` : ''}</div><div class="f">${this._src(o, now)}<button class="x" id="close">${ic('close')}Schließen</button></div></div></div>` : '';

    const html = `
<header class="c head"><div class="ico">${ic('news')}</div><div class="t"><b>${esc(c.title)}</b><span>${esc(line)}</span></div>
${this._channels.map((s, n) => s.brief && !clip ? '' : `<button class="tv${n === this._live ? ' on' : ''}" data-tv="${n}" aria-pressed="${n === this._live}" title="${esc(s.brief ? c.brief_title : `${s.name} live`)} ${n === this._live ? 'beenden' : 'ansehen'}">${ic('live')}${esc(s.name)}</button>`).join('')}
<button class="again" id="again" title="Jetzt nach neuen Meldungen suchen">${ic('again')}<span class="num"></span></button>
<div class="clock"><b class="num">${two(d.getHours())}:${two(d.getMinutes())}</b><span>${esc(d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }))}</span></div></header>
${news}`;
    if (html !== this._html) {
      this._html = html;
      this._stage.className = `stage${r.road.length ? '' : ' noway'}${am ? ' am' : ''}`;
      this._body.innerHTML = html;
    }
    if (right !== this._rightHtml) {
      this._rightHtml = right;
      const had = this._root.activeElement && this._root.activeElement.dataset.go;
      this._right.innerHTML = right;
      if (had) (this._right.querySelector(`[data-go="${had}"]`) || this._stage).focus({ preventScroll: true });
      const f = this._flip;
      const page = f && this._right.querySelector(`[data-side="${f.k}"] > button`);
      if (page && page.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        page.animate([{ transform: `translateX(${f.step * 60}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
      }
    }
    this._flip = null;
    if (sheet !== this._sheet) {
      this._sheet = sheet;
      this._over.innerHTML = sheet;
    }
    this._trim();
    this._place();
    this._status();
    this._fit();
    if (o && this._focused !== o) this._root.getElementById('close').focus({ preventScroll: true });
    this._focused = o;
  }

  static getStubConfig(hass) {
    const found = Object.keys((hass && hass.states) || {}).filter((id) => /^sensor\./.test(id) && Array.isArray(hass.states[id].attributes.entries));
    return { theme: 'auto', region: found.length ? found.slice(0, 1) : ['sensor.news'] };
  }
}

if (!customElements.get('ha-news-card')) {
  customElements.define('ha-news-card', HaNewsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'ha-news-card',
    name: 'ha-news-card',
    description: 'Nachrichten für morgens: Meldungen für unterwegs, die Region mit Aufmacher und je eine Top-Meldung aus Deutschland und der Welt.',
  });
  console.info(`%c ha-news-card ${VERSION} `, 'background:#1E9E7A;color:#fff;border-radius:3px');
  startAlert(window, qr);
}

})();
