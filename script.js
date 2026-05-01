const data = {
    capacitor: {
        manufacturers: {
            murata: 'Murata (GRM)',
            tdk: 'TDK (C Series)',
            samsung: 'Samsung (CL)'
        },
        sizes: {
            '0402': '0402 (1005 Metric)',
            '0603': '0603 (1608 Metric)',
            '0805': '0805 (2012 Metric)',
            '1206': '1206 (3216 Metric)'
        },
        units: {
            '1': 'pF',
            '1000': 'nF',
            '1000000': 'µF'
        },
        tolerances: {
            'J': '±5% (J)',
            'K': '±10% (K)',
            'M': '±20% (M)'
        },
        voltages: {
            '6.3': '6.3V',
            '10': '10V',
            '16': '16V',
            '25': '25V',
            '50': '50V',
            '100': '100V'
        },
        dielectrics: {
            'C0G': 'C0G (NP0)',
            'X7R': 'X7R',
            'X5R': 'X5R'
        }
    },
    resistor: {
        manufacturers: {
            yageo: 'Yageo (RC)',
            vishay: 'Vishay (CRCW)'
        },
        sizes: {
            '0402': '0402',
            '0603': '0603',
            '0805': '0805',
            '1206': '1206'
        },
        units: {
            '1': 'Ω (Ohm)',
            '1000': 'kΩ (KiloOhm)',
            '1000000': 'MΩ (MegaOhm)'
        },
        tolerances: {
            'F': '±1% (F)',
            'J': '±5% (J)'
        }
    }
};

let currentType = 'capacitor';

// DOM Elements
const typeBtns = document.querySelectorAll('.tab-btn');
const manufacturerSelect = document.getElementById('manufacturer');
const sizeSelect = document.getElementById('size');
const unitSelect = document.getElementById('unit');
const toleranceSelect = document.getElementById('tolerance');
const voltageSelect = document.getElementById('voltage');
const dielectricSelect = document.getElementById('dielectric');
const valueInput = document.getElementById('value');
const resultMpn = document.getElementById('result-mpn');
const copyBtn = document.getElementById('copy-btn');
const toast = document.getElementById('toast');
const stockInfo = document.getElementById('stock-info');
const jlcStock = document.getElementById('jlc-stock');
const digikeyLink = document.getElementById('digikey-link');
const mouserLink = document.getElementById('mouser-link');

const voltageGroup = document.getElementById('voltage-group');
const dielectricGroup = document.getElementById('dielectric-group');

let stockTimeout = null;

// Initialization
function init() {
    setupEventListeners();
    updateFormOptions(currentType);
}

function setupEventListeners() {
    typeBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            typeBtns.forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');
            currentType = e.currentTarget.dataset.type;
            updateFormOptions(currentType);
            generateMPN();
        });
    });

    const formElements = [manufacturerSelect, sizeSelect, unitSelect, toleranceSelect, voltageSelect, dielectricSelect, valueInput];
    formElements.forEach(el => {
        if (el) el.addEventListener('input', generateMPN);
    });

    copyBtn.addEventListener('click', () => {
        if (resultMpn.textContent && !resultMpn.classList.contains('error')) {
            navigator.clipboard.writeText(resultMpn.textContent).then(() => {
                toast.classList.add('show');
                setTimeout(() => toast.classList.remove('show'), 2000);
            });
        }
    });
}

function populateSelect(selectElement, optionsObj) {
    selectElement.innerHTML = '';
    for (const [val, label] of Object.entries(optionsObj)) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = label;
        selectElement.appendChild(opt);
    }
}

function updateFormOptions(type) {
    const d = data[type];
    populateSelect(manufacturerSelect, d.manufacturers);
    populateSelect(sizeSelect, d.sizes);
    populateSelect(unitSelect, d.units);
    populateSelect(toleranceSelect, d.tolerances);

    if (type === 'capacitor') {
        voltageGroup.style.display = 'flex';
        dielectricGroup.style.display = 'flex';
        populateSelect(voltageSelect, d.voltages);
        populateSelect(dielectricSelect, d.dielectrics);
        valueInput.placeholder = "Ex: 100";
        toleranceSelect.value = 'K'; // Default to 10%
    } else {
        voltageGroup.style.display = 'none';
        dielectricGroup.style.display = 'none';
        valueInput.placeholder = "Ex: 4.7";
        toleranceSelect.value = 'F'; // Default to 1% for resistors
    }
}

function getEiaCode(value, unit, is1Percent = false) {
    let num = parseFloat(value) * parseFloat(unit);
    if (isNaN(num) || num <= 0) return null;

    // Convert to scientific notation
    let exp = Math.floor(Math.log10(num));
    let base = num / Math.pow(10, exp);

    if (is1Percent) {
        // 4 digit code (3 sig figs + multiplier)
        let sig = Math.round(base * 100);
        let mult = exp - 2;
        if (mult < 0) return null; // Very small values might need special handling (R format)
        return sig.toString() + mult.toString();
    } else {
        // 3 digit code (2 sig figs + multiplier)
        let sig = Math.round(base * 10);
        let mult = exp - 1;
        if (mult < 0) return null; // Like 4.7 ohm -> "4R7"
        return sig.toString() + mult.toString();
    }
}

function getResistorRFormat(value, unit) {
    let num = parseFloat(value) * parseFloat(unit);
    if (isNaN(num) || num <= 0) return null;

    if (num >= 1000000) {
        let v = num / 1000000;
        return v.toString().replace('.', 'M') + (v % 1 === 0 ? 'M0' : '').substring(0, 3).padEnd(4, '0');
    } else if (num >= 1000) {
        let v = num / 1000;
        let str = v.toString().replace('.', 'K');
        if (!str.includes('K')) str += 'K';
        return str;
    } else {
        let str = num.toString().replace('.', 'R');
        if (!str.includes('R')) str += 'R';
        return str;
    }
}

function generateMPN() {
    const val = valueInput.value;
    if (!val) {
        resultMpn.textContent = "Enter a value...";
        resultMpn.classList.add('error');
        return;
    }

    try {
        let mpn = "";
        const mfg = manufacturerSelect.value;
        const size = sizeSelect.value;
        const unit = unitSelect.value;
        const tol = toleranceSelect.value;

        if (currentType === 'capacitor') {
            const volt = voltageSelect.value;
            const diel = dielectricSelect.value;

            // Get 3-digit cap code (value in pF)
            const pF = parseFloat(val) * parseFloat(unit);
            let exp = Math.floor(Math.log10(pF));
            let base = Math.round(pF / Math.pow(10, exp) * 10);
            let mult = exp - 1;
            if (mult < 0) mult = 0;
            const capCode = `${base}${mult}`;

            if (mfg === 'murata') {
                const sizeMap = { '0402': '15', '0603': '18', '0805': '21', '1206': '31' };
                const thickMap = { '0402': '5', '0603': '8', '0805': 'A', '1206': 'C' };
                const dielMap = { 'C0G': '5C', 'X7R': 'R7', 'X5R': 'R6' };
                const voltMap = { '6.3': '0J', '10': '1A', '16': '1C', '25': '1E', '50': '1H', '100': '2A' };

                mpn = `GRM${sizeMap[size]}${thickMap[size]}${dielMap[diel]}${voltMap[volt]}${capCode}${tol}`;
            }
            else if (mfg === 'tdk') {
                const sizeMap = { '0402': '1005', '0603': '1608', '0805': '2012', '1206': '3216' };
                const voltMap = { '6.3': '0J', '10': '1A', '16': '1C', '25': '1E', '50': '1H', '100': '2A' };
                const thickMap = { '0402': '050', '0603': '080', '0805': '125', '1206': '160' };

                mpn = `C${sizeMap[size]}${diel}${voltMap[volt]}${capCode}${tol}${thickMap[size]}`;
            }
            else if (mfg === 'samsung') {
                const sizeMap = { '0402': '05', '0603': '10', '0805': '21', '1206': '31' };
                const dielMap = { 'C0G': 'C', 'X7R': 'B', 'X5R': 'A' };
                const voltMap = { '6.3': 'Q', '10': 'P', '16': 'O', '25': 'A', '50': 'B', '100': 'C' };
                const thickMap = { '0402': '5', '0603': '8', '0805': 'F', '1206': 'H' };

                mpn = `CL${sizeMap[size]}${dielMap[diel]}${capCode}${tol}${voltMap[volt]}${thickMap[size]}`;
            }

        } else if (currentType === 'resistor') {
            const is1Pct = tol === 'F';
            const num = parseFloat(val) * parseFloat(unit);

            if (mfg === 'yageo') {
                // RC0603FR-0710KL
                let valStr = "";
                if (num >= 1000000) valStr = (num / 1000000).toString() + "M";
                else if (num >= 1000) valStr = (num / 1000).toString() + "K";
                else valStr = num.toString() + "R";

                mpn = `RC${size}${tol}R-07${valStr}L`;
            }
            else if (mfg === 'vishay') {
                // CRCW060310K0FKEA
                let code = "";
                if (num < 10) {
                    code = num.toFixed(2).replace('.', 'R');
                } else if (num < 100) {
                    code = num.toFixed(1).replace('.', 'R');
                } else {
                    let eia = getEiaCode(val, unit, is1Pct);
                    if (eia) code = eia;
                    else code = num.toString();
                }
                mpn = `CRCW${size}${code}${tol}KEA`;
            }
        }

        resultMpn.textContent = mpn;
        resultMpn.classList.remove('error');
        
        fetchStockInfo(mpn);

    } catch (err) {
        resultMpn.textContent = "Generation error";
        resultMpn.classList.add('error');
        console.error(err);
    }
}

function fetchStockInfo(mpn) {
    if (stockTimeout) clearTimeout(stockTimeout);
    
    stockInfo.classList.remove('hidden');
    jlcStock.textContent = "Searching...";
    
    // Update links for Mouser and DigiKey
    digikeyLink.href = `https://www.digikey.com/en/products/result?keywords=${encodeURIComponent(mpn)}`;
    mouserLink.href = `https://www.mouser.com/c/?q=${encodeURIComponent(mpn)}`;
    
    stockTimeout = setTimeout(async () => {
        try {
            const response = await fetch(`https://jlcsearch.tscircuit.com/api/search?q=${mpn}`);
            if (!response.ok) throw new Error('API Error');
            const data = await response.json();
            
            if (data.components && data.components.length > 0) {
                // Find exact match or use the first one
                let part = data.components.find(c => c.mfr === mpn) || data.components[0];
                jlcStock.textContent = new Intl.NumberFormat('en-US').format(part.stock) + " pcs";
            } else {
                jlcStock.textContent = "Not found";
            }
        } catch (error) {
            console.error("JLCPCB stock error:", error);
            jlcStock.textContent = "API Error";
        }
    }, 500); // 500ms debounce
}

// Start app
document.addEventListener('DOMContentLoaded', init);
