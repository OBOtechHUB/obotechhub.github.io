// Dati di Zavorra WRR (telai e tabelle OBO cap. 11, tab. 5-8): file generato da strumenti/zavorra/tabella.mjs
// dalla tabella condivisa «Torrette OBO – Dati dei sistemi» (fogli WRR telai, WRR zavorra, WRR inverter e WRR quadri di stringa). Valori tra parentesi = pubblicati da OBO tra parentesi (da verificare).
export const DATI = {
 "altezzaTelaio": 1554,
 "colonne": [
  2000,
  2500,
  3500,
  5500,
  7500,
  11500
 ],
 "velocita": [
  80,
  90,
  100,
  110,
  120,
  130,
  140,
  150,
  160,
  170
 ],
 "pressioni": [
  0.31,
  0.39,
  0.48,
  0.58,
  0.69,
  0.82,
  0.95,
  1.09,
  1.23,
  1.39
 ],
 "numeroTabella": {
  "1500-45": 5,
  "1000-45": 6,
  "1500-30": 7,
  "1000-30": 8
 },
 "tabelle": {
  "1500-45": [
   [
    "33",
    "38",
    "48",
    "68",
    "89",
    "129"
   ],
   [
    "61",
    "67",
    "80",
    "106",
    "132",
    "183"
   ],
   [
    "92",
    "100",
    "116",
    "148",
    "180",
    "243"
   ],
   [
    "127",
    "136",
    "156",
    "194",
    "233",
    "309"
   ],
   [
    "165",
    "176",
    "199",
    "245",
    "291",
    "(382)"
   ],
   [
    "206",
    "219",
    "246",
    "300",
    "(354)",
    "(461)"
   ],
   [
    "250",
    "266",
    "297",
    "(359)",
    "(422)",
    "(546)"
   ],
   [
    "298",
    "(316)",
    "(352)",
    "(423)",
    "(495)",
    "(638)"
   ],
   [
    "(349)",
    "(370)",
    "(410)",
    "(492)",
    "(573)",
    "(736)"
   ],
   [
    "(404)",
    "(427)",
    "(473)",
    "(564)",
    "(656)",
    "(840)"
   ]
  ],
  "1000-45": [
   [
    "41",
    "54",
    "52",
    "67",
    "82",
    "(143)"
   ],
   [
    "57",
    "61",
    "71",
    "(98)",
    "(136)",
    "(213)"
   ],
   [
    "74",
    "80",
    "(101)",
    "(149)",
    "(196)",
    "(292)"
   ],
   [
    "(105)",
    "(119)",
    "(148)",
    "(206)",
    "(263)",
    "(378)"
   ],
   [
    "(148)",
    "(165)",
    "(199)",
    "(268)",
    "(336)",
    "(473)"
   ],
   [
    "(195)",
    "(215)",
    "(255)",
    "(336)",
    "(416)",
    "(577)"
   ],
   [
    "(245)",
    "(269)",
    "(315)",
    "(409)",
    "(502)",
    "(688)"
   ],
   [
    "(300)",
    "(326)",
    "(380)",
    "(487)",
    "(594)",
    "(808)"
   ],
   [
    "(358)",
    "(388)",
    "(449)",
    "(571)",
    "(693)",
    "(936)"
   ],
   [
    "(420)",
    "(454)",
    "(523)",
    "(660)",
    "(797)",
    "(1072)"
   ]
  ],
  "1500-30": [
   [
    "11",
    "16",
    "26",
    "46",
    "67",
    "107"
   ],
   [
    "33",
    "39",
    "52",
    "78",
    "104",
    "155"
   ],
   [
    "58",
    "66",
    "82",
    "113",
    "145",
    "209"
   ],
   [
    "85",
    "95",
    "114",
    "154",
    "191",
    "268"
   ],
   [
    "115",
    "126",
    "149",
    "195",
    "241",
    "(332)"
   ],
   [
    "148",
    "161",
    "188",
    "242",
    "295",
    "(403)"
   ],
   [
    "183",
    "198",
    "229",
    "292",
    "(354)",
    "(478)"
   ],
   [
    "221",
    "238",
    "274",
    "(346)",
    "(417)",
    "(560)"
   ],
   [
    "261",
    "281",
    "(322)",
    "(403)",
    "(485)",
    "(647)"
   ],
   [
    "304",
    "(327)",
    "(373)",
    "(465)",
    "(556)",
    "(470)"
   ]
  ],
  "1000-30": [
   [
    "12",
    "17",
    "28",
    "48",
    "68",
    "109"
   ],
   [
    "30",
    "36",
    "49",
    "75",
    "100",
    "152"
   ],
   [
    "49",
    "57",
    "73",
    "105",
    "136",
    "(200)"
   ],
   [
    "70",
    "80",
    "99",
    "138",
    "176",
    "(253)"
   ],
   [
    "94",
    "105",
    "128",
    "174",
    "(219)",
    "(311)"
   ],
   [
    "119",
    "133",
    "159",
    "(213)",
    "(267)",
    "(374)"
   ],
   [
    "147",
    "162",
    "(193)",
    "(256)",
    "(318)",
    "(442)"
   ],
   [
    "176",
    "(194)",
    "(230)",
    "(301)",
    "(373)",
    "(516)"
   ],
   [
    "(208)",
    "(228)",
    "(269)",
    "(350)",
    "(431)",
    "(594)"
   ],
   [
    "(241)",
    "(264)",
    "(310)",
    "(402)",
    "(494)",
    "(677)"
   ]
  ]
 },
 "telai": {
  "F1500": {
   "name": "WRR F1500",
   "code": "5904015",
   "w": 1500,
   "double": false,
   "prof": 725,
   "largh": 1651,
   "kg": 50.2,
   "fonteKg": "https://www.obo.it/out/media/WRR_F1500-5904015-en_GB.pdf"
  },
  "F1000": {
   "name": "WRR F1000",
   "code": "5904013",
   "w": 1000,
   "double": false,
   "prof": 725,
   "largh": 1151,
   "kg": 40.1,
   "fonteKg": "https://www.obo.it/out/media/WRR_F1000-5904013-en_GB.pdf"
  },
  "D1500": {
   "name": "WRR D1500",
   "code": "5904029",
   "w": 1500,
   "double": true,
   "prof": 1300,
   "largh": 1651,
   "kg": 72.6,
   "fonteKg": "https://www.obo.it/out/media/WRR_D1500-5904029-en_GB.pdf"
  },
  "D1000": {
   "name": "WRR D1000",
   "code": "5904026",
   "w": 1000,
   "double": true,
   "prof": 1300,
   "largh": 1151,
   "kg": 52.8,
   "fonteKg": "https://www.obo.it/out/media/WRR_D1000-5904026-en_GB.pdf"
  },
  "W1000": {
   "name": "WRR W1000",
   "code": "5904005",
   "w": 1000,
   "double": false,
   "wall": true,
   "h": 1501,
   "prof": 468,
   "largh": 1082,
   "kg": 28.8,
   "fonteKg": "https://www.obo.it/out/media/WRR_W1000-5904005-en_GB.pdf"
  },
  "W1500": {
   "name": "WRR W1500",
   "code": "5904007",
   "w": 1500,
   "double": false,
   "wall": true,
   "h": 1501,
   "prof": 468,
   "largh": 1582,
   "kg": 36.3,
   "fonteKg": "https://www.obo.it/out/media/WRR_W1500-5904007-en_GB.pdf"
  }
 },
 "inverter": [
  {
   "marca": "Huawei",
   "modello": "SUN2000-30KTL-M3",
   "kw": 30,
   "w": 640,
   "h": 530,
   "p": 270,
   "kg": 43,
   "fonte": "https://solar.huawei.com/-/media/Solar/attachment/pdf/eu/datasheet/SUN2000-30-40KTL-M3-GR.pdf",
   "verificato": "2026-12-04",
   "nota": "peso con piastra di montaggio"
  },
  {
   "marca": "Huawei",
   "modello": "SUN2000-36KTL-M3",
   "kw": 36,
   "w": 640,
   "h": 530,
   "p": 270,
   "kg": 43,
   "fonte": "https://solar.huawei.com/-/media/Solar/attachment/pdf/eu/datasheet/SUN2000-30-40KTL-M3-GR.pdf",
   "verificato": "2026-12-04",
   "nota": "peso con piastra di montaggio"
  },
  {
   "marca": "Huawei",
   "modello": "SUN2000-40KTL-M3",
   "kw": 40,
   "w": 640,
   "h": 530,
   "p": 270,
   "kg": 43,
   "fonte": "https://solar.huawei.com/-/media/Solar/attachment/pdf/eu/datasheet/SUN2000-30-40KTL-M3-GR.pdf",
   "verificato": "2026-12-04",
   "nota": "peso con piastra di montaggio"
  },
  {
   "marca": "Huawei",
   "modello": "SUN2000-50KTL-M3",
   "kw": 50,
   "w": 640,
   "h": 530,
   "p": 270,
   "kg": 49,
   "fonte": "https://solar.huawei.com/-/media/Solar/attachment/pdf/eu/datasheet/SUN2000-50kTL-M3-Datasheet.pdf",
   "verificato": "2026-12-03",
   "nota": "peso con piastra di montaggio"
  },
  {
   "marca": "Huawei",
   "modello": "SUN2000-100KTL-M2",
   "kw": 100,
   "w": 1035,
   "h": 700,
   "p": 365,
   "kg": 93,
   "fonte": "https://solar.huawei.com/admin/asset/v1/pro/view/e40e432cf2bc4c60b76e1905ea67f324.pdf",
   "verificato": "2026-12-04",
   "nota": "peso con piastra di montaggio"
  },
  {
   "marca": "Huawei",
   "modello": "SUN2000-115KTL-M2",
   "kw": 115,
   "w": 1035,
   "h": 700,
   "p": 365,
   "kg": 93,
   "fonte": "https://solar.huawei.com/admin/asset/v1/pro/view/d139d301153e4d72a3b775ce835e4c48.pdf",
   "verificato": "2026-12-04",
   "nota": "peso massimo (≤ 93 kg) con piastra di montaggio"
  },
  {
   "marca": "Huawei",
   "modello": "SUN2000-150K-MG0",
   "kw": 150,
   "w": 1000,
   "h": 710,
   "p": 395,
   "kg": 99,
   "fonte": "https://solar.huawei.com/en/products/sun2000-150k-mg0/specs/",
   "verificato": "2026-12-03",
   "nota": "peso massimo (≤ 99 kg) con piastra di montaggio"
  },
  {
   "marca": "SMA",
   "modello": "Sunny Tripower X 12 (STP 12-50)",
   "kw": 12,
   "w": 728,
   "h": 762,
   "p": 266,
   "kg": 35,
   "fonte": "https://files.sma.de/downloads/STPxx-50-DS-de-22.pdf",
   "verificato": "2026-12-04",
   "nota": ""
  },
  {
   "marca": "SMA",
   "modello": "Sunny Tripower X 15 (STP 15-50)",
   "kw": 15,
   "w": 728,
   "h": 762,
   "p": 266,
   "kg": 35,
   "fonte": "https://files.sma.de/downloads/STPxx-50-DS-de-22.pdf",
   "verificato": "2026-12-04",
   "nota": ""
  },
  {
   "marca": "SMA",
   "modello": "Sunny Tripower X 20 (STP 20-50)",
   "kw": 20,
   "w": 728,
   "h": 762,
   "p": 266,
   "kg": 35,
   "fonte": "https://files.sma.de/downloads/STPxx-50-DS-de-22.pdf",
   "verificato": "2026-12-04",
   "nota": ""
  },
  {
   "marca": "SMA",
   "modello": "Sunny Tripower X 25 (STP 25-50)",
   "kw": 25,
   "w": 728,
   "h": 762,
   "p": 266,
   "kg": 35,
   "fonte": "https://files.sma.de/downloads/STPxx-50-DS-de-22.pdf",
   "verificato": "2026-12-04",
   "nota": ""
  },
  {
   "marca": "SMA",
   "modello": "Sunny Tripower CORE1 (STP 50-41)",
   "kw": 50,
   "w": 569,
   "h": 733,
   "p": 621,
   "kg": 84,
   "fonte": "https://files.sma.de/downloads/STP50-41-DS-it-16.pdf",
   "verificato": "2026-12-03",
   "nota": "senza piedi né sezionatore DC"
  },
  {
   "marca": "SMA",
   "modello": "Sunny Tripower CORE2 (STP 110-60)",
   "kw": 110,
   "w": 1117,
   "h": 682,
   "p": 363,
   "kg": 93.5,
   "fonte": "https://files.sma.de/downloads/STP110-60-AFCI-DS-it-21.pdf",
   "verificato": "2026-12-03",
   "nota": ""
  },
  {
   "marca": "Sungrow",
   "modello": "SG33CX",
   "kw": 33,
   "w": 702,
   "h": 595,
   "p": 310,
   "kg": 50,
   "fonte": "https://www.solartraders.com/uploads/production/data_sheet/file/8098/datasheet_Sungrow_SG50CX.pdf?locale=de",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: la scheda ufficiale Sungrow non è più disponibile (modello sostituito dalla serie CX-P2)",
   "ufficiale": false
  },
  {
   "marca": "Sungrow",
   "modello": "SG40CX",
   "kw": 40,
   "w": 782,
   "h": 645,
   "p": 310,
   "kg": 58,
   "fonte": "https://www.solartraders.com/uploads/production/data_sheet/file/8098/datasheet_Sungrow_SG50CX.pdf?locale=de",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: la scheda ufficiale Sungrow non è più disponibile (modello sostituito dalla serie CX-P2)",
   "ufficiale": false
  },
  {
   "marca": "Sungrow",
   "modello": "SG50CX",
   "kw": 50,
   "w": 782,
   "h": 645,
   "p": 310,
   "kg": 62,
   "fonte": "https://www.solartraders.com/uploads/production/data_sheet/file/8098/datasheet_Sungrow_SG50CX.pdf?locale=de",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: la scheda ufficiale Sungrow non è più disponibile (modello sostituito dalla serie CX-P2)",
   "ufficiale": false
  },
  {
   "marca": "Sungrow",
   "modello": "SG110CX",
   "kw": 110,
   "w": 1051,
   "h": 660,
   "p": 362.5,
   "kg": 89,
   "fonte": "https://uk.sungrowpower.com/upload/file/20230302/EN%20DS%20SG110CX%20V112%20Premium%20Datasheet.pdf",
   "verificato": "2026-12-04",
   "nota": "potenza in kVA a 45 °C; peso 89 kg sulla scheda ufficiale (85 kg su quella del distributore)"
  },
  {
   "marca": "Sungrow",
   "modello": "SG350HX",
   "kw": 320,
   "w": 1165,
   "h": 870,
   "p": 361,
   "kg": 122,
   "fonte": "https://info-support.sungrowpower.com/datasheet-materials/726ad188-2cca-4dde-8673-7e05c65dec80.pdf",
   "verificato": "2026-12-03",
   "nota": "scheda della versione US; potenza 320 kVA a 40 °C; peso massimo (≤ 122 kg)"
  },
  {
   "marca": "Fronius",
   "modello": "Tauro 50-3-P",
   "kw": 50,
   "w": 1109,
   "h": 755,
   "p": 346.2,
   "kg": 98,
   "fonte": "https://www.fronius.com/en-gb/uk/solar-energy/installers-partners/technical-data/all-products/inverters/fronius-tauro/tauro-50-3-p",
   "verificato": "2026-12-03",
   "nota": "la scheda dà lunghezza 1109 e larghezza 755: controllare il verso di montaggio"
  },
  {
   "marca": "Solis",
   "modello": "S5-GC50K",
   "kw": 50,
   "w": 691,
   "h": 578,
   "p": 338,
   "kg": 53.7,
   "fonte": "https://solisinverters.com/uploads/file/Solis_datasheet_S5-GC(50-60)K_FRA_V2,1_202411.pdf",
   "verificato": "2026-12-04",
   "nota": ""
  },
  {
   "marca": "Solis",
   "modello": "S5-GC60K",
   "kw": 60,
   "w": 691,
   "h": 578,
   "p": 338,
   "kg": 53.7,
   "fonte": "https://solisinverters.com/uploads/file/Solis_datasheet_S5-GC(50-60)K_FRA_V2,1_202411.pdf",
   "verificato": "2026-12-04",
   "nota": ""
  },
  {
   "marca": "GoodWe",
   "modello": "GW25K-MT",
   "kw": 25,
   "w": 480,
   "h": 590,
   "p": 200,
   "kg": 40,
   "fonte": "https://en.goodwe.com/Skippower/downloadFileF?id=979&mid=60",
   "verificato": "2026-12-04",
   "nota": ""
  },
  {
   "marca": "GoodWe",
   "modello": "GW30K-MT",
   "kw": 30,
   "w": 480,
   "h": 590,
   "p": 200,
   "kg": 40,
   "fonte": "https://en.goodwe.com/Skippower/downloadFileF?id=979&mid=60",
   "verificato": "2026-12-04",
   "nota": ""
  },
  {
   "marca": "GoodWe",
   "modello": "GW80K-SMT",
   "kw": 80,
   "w": 700,
   "h": 550,
   "p": 260,
   "kg": 64,
   "fonte": "https://en.goodwe.com/Skippower/downloadFileF?id=2657&mid=60",
   "verificato": "2026-12-04",
   "nota": ""
  },
  {
   "marca": "Growatt",
   "modello": "MAX 100KTL3 MV",
   "kw": 100,
   "w": 860,
   "h": 600,
   "p": 300,
   "kg": 86,
   "fonte": "https://www.solartraders.com/uploads/production/data_sheet/file/9147/5d71d5df27221.pdf?locale=de",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: scheda tecnica non trovata sul sito Growatt (solo distributori)",
   "ufficiale": false
  },
  {
   "marca": "Sungrow",
   "modello": "SG33CX-P2",
   "kw": 33,
   "w": 645,
   "h": 575,
   "p": 245,
   "kg": 38,
   "fonte": "https://fra.sungrowpower.com/upload/file/20230428/FR_DS_SG33_50CX-P2_Fiche_Technique.pdf",
   "verificato": "2026-12-04",
   "nota": "potenza in kVA"
  },
  {
   "marca": "Sungrow",
   "modello": "SG50CX-P2",
   "kw": 50,
   "w": 645,
   "h": 575,
   "p": 245,
   "kg": 41,
   "fonte": "https://fra.sungrowpower.com/upload/file/20230428/FR_DS_SG33_50CX-P2_Fiche_Technique.pdf",
   "verificato": "2026-12-04",
   "nota": "potenza in kVA"
  }
 ],
 "quadri": [
  {
   "marca": "Weidmüller",
   "modello": "PV Next PVN1M2I6S0FXV2O0TXPX10 (2683350000)",
   "ingressi": "6 stringhe, 2 MPPT",
   "w": 372,
   "h": 330,
   "p": 214,
   "kg": 4.511,
   "fonte": "https://www.mouser.es/datasheet/3/864/1/2683350000_PVN1M2I6S0FXV2O0TXPX10_en.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: scheda ufficiale Weidmüller non raggiungibile oggi (fonte distributore)",
   "ufficiale": false
  },
  {
   "marca": "Weidmüller",
   "modello": "PV Next PVN1M2I6S0F3V2O1TXPX10 (2683300000)",
   "ingressi": "6 stringhe, 2 MPPT",
   "w": 558,
   "h": 334,
   "p": 249,
   "kg": 6.981,
   "fonte": "https://datasheet.weidmueller.com/pdf/de/2683300000/scope/2",
   "verificato": "2026-12-04",
   "nota": "fuori produzione (consegne fino al 31/12/2024); alternativa Weidmüller: PVN DC 3IF 3O 2MPP SW SPD1R WM4 10"
  },
  {
   "marca": "Weidmüller",
   "modello": "PV Next PVN1M3I9S0FXV1O1TXPX10 (2683220000)",
   "ingressi": "9 stringhe, 3 MPPT",
   "w": 558,
   "h": 334,
   "p": 249,
   "kg": 6.9,
   "fonte": "https://datasheet.weidmueller.com/pdf/en/2683220000/scope/2",
   "verificato": "2026-12-04",
   "nota": "fuori produzione (ordini fino al 31/12/2025); alternativa Weidmüller: PVN DC 3I 3O 3MPP SW SPD1R WM4 11"
  },
  {
   "marca": "Weidmüller",
   "modello": "PVN DC 3I 3O 2MPP SW SPD1R CG 11 (2890600000)",
   "ingressi": "6 stringhe, 2 MPPT",
   "w": 400,
   "h": 235,
   "p": 172,
   "kg": 4.21,
   "fonte": "https://shop.solexis.ch/it/documents/file/electricit%c3%a9/weidm%c3%bcller/ft_it_weidm%c3%bcller_boitier_2890600000_e4e01-258.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: scheda ufficiale Weidmüller non raggiungibile oggi (fonte distributore); la descrizione della scheda dà larghezza 200 mm, la tabella 400 mm: verificare",
   "ufficiale": false
  },
  {
   "marca": "Weidmüller",
   "modello": "PVC DC 2I 1O 12MPP SPD1R EVO 11",
   "ingressi": "24 stringhe, 12 MPPT",
   "w": 600,
   "h": 469.5,
   "p": 248.9,
   "kg": 19.1,
   "fonte": "https://shop.krannich-solar.com/de-ch/product-downloads/6353860/GAK-PVC-DC-2INx12-12MPPT-SPD1R-EVO-1-1kV/Datasheet-IT.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: scheda del distributore; sul sito Weidmüller c'è la versione 2I 2O (riga in fondo)",
   "ufficiale": false
  },
  {
   "marca": "Phoenix Contact",
   "modello": "SOL-SC-1ST-0-DC-2MPPT-2001 (2403337)",
   "ingressi": "2 stringhe, 2 MPPT",
   "w": 180,
   "h": 180,
   "p": 111,
   "kg": 1.9,
   "fonte": "https://www.phoenixcontact.com/it/prodotti/2403337/pdf",
   "verificato": "2026-12-03",
   "nota": ""
  },
  {
   "marca": "Phoenix Contact",
   "modello": "SOL-SC-2ST-0-DC-2MPPT-1001EQ (1117754)",
   "ingressi": "4 stringhe, 2 MPPT",
   "w": 254,
   "h": 180,
   "p": 111,
   "kg": 2.097,
   "fonte": "https://www.phoenixcontact.com/it/prodotti/1117754/pdf",
   "verificato": "2026-12-03",
   "nota": ""
  },
  {
   "marca": "Phoenix Contact",
   "modello": "SOL-SC-2ST-0-DC-2MPPT-1300FS (1137059)",
   "ingressi": "4 stringhe, 2 MPPT",
   "w": 400,
   "h": 400,
   "p": 200,
   "kg": 9.046,
   "fonte": "https://www.phoenixcontact.com/it/prodotti/1137059/pdf",
   "verificato": "2026-12-03",
   "nota": ""
  },
  {
   "marca": "Taru",
   "modello": "GAK 2INx2 2MPPT 2ÜS MC4",
   "ingressi": "4 stringhe, 2 MPPT",
   "w": 256,
   "h": 250,
   "p": 140,
   "kg": 2.5,
   "fonte": "https://shop.krannich-solar.com/ch-it/accessori/giunzioni/6900/gak-2inx2-2mppt-2ues-mc4",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: scheda solo del distributore Krannich; la pagina dà lunghezza 256 × altezza 250 × profondità 140",
   "ufficiale": false
  },
  {
   "marca": "Contact Italia",
   "modello": "QCM1601 / QCM1801 / QCM1101",
   "ingressi": "1 stringa",
   "w": 340,
   "h": 282,
   "p": 141,
   "fonte": "https://elettroclimashop.com/cdn/3617469.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso un distributore; peso non indicato nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Contact Italia",
   "modello": "QCM1602 / QCM1802 / QCM1102",
   "ingressi": "2 stringhe",
   "w": 340,
   "h": 282,
   "p": 141,
   "fonte": "https://elettroclimashop.com/cdn/3617469.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso un distributore; peso non indicato nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Contact Italia",
   "modello": "QCM1603…QCM1606 (e serie 18/11)",
   "ingressi": "da 3 a 6 stringhe",
   "w": 340,
   "h": 432,
   "p": 161,
   "fonte": "https://elettroclimashop.com/cdn/3617469.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso un distributore; peso non indicato nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Contact Italia",
   "modello": "QCM2602 / QCM2802 / QCM2102",
   "ingressi": "2 stringhe indipendenti",
   "w": 340,
   "h": 432,
   "p": 161,
   "fonte": "https://elettroclimashop.com/cdn/3617469.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso un distributore; peso non indicato nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Contact Italia",
   "modello": "QSB16",
   "ingressi": "16 stringhe indipendenti",
   "w": 850,
   "h": 550,
   "p": 300,
   "fonte": "https://elettroclimashop.com/cdn/3617469.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso un distributore; peso non indicato nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Contact Italia",
   "modello": "QSB24",
   "ingressi": "24 stringhe indipendenti",
   "w": 850,
   "h": 550,
   "p": 300,
   "fonte": "https://elettroclimashop.com/cdn/3617469.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso un distributore; peso non indicato nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Cabur",
   "modello": "ISB0101CA10",
   "ingressi": "1 stringa, 1 MPPT",
   "w": 275,
   "h": 200,
   "p": 111,
   "fonte": "https://www.cabur.it/en/prodotto/isb0101ca10",
   "verificato": "2026-12-04",
   "nota": "peso non indicato; la scheda dà 275 x 200 x 111 mm con i connettori senza dire quale è la larghezza"
  },
  {
   "marca": "Cabur",
   "modello": "ISB0402CA10",
   "ingressi": "4 stringhe, 2 MPPT",
   "w": 295,
   "h": 495,
   "p": 130,
   "fonte": "https://www.cabur.it/en/prodotto/isb0402ca10/",
   "verificato": "2026-12-03",
   "nota": "peso non indicato; misure con i connettori, la scheda non dice quale è la larghezza"
  },
  {
   "marca": "Cabur",
   "modello": "ISL0201CA10",
   "ingressi": "2 stringhe, 1 MPPT",
   "w": 460,
   "h": 340,
   "p": 143,
   "fonte": "https://cabur.it/en/prodotto/isl0201ca10",
   "verificato": "2026-12-04",
   "nota": "peso non indicato; misure con i connettori, la scheda non dice quale è la larghezza"
  },
  {
   "marca": "Cabur",
   "modello": "ISL0202CA10",
   "ingressi": "2 stringhe, 2 MPPT",
   "w": 460,
   "h": 340,
   "p": 143,
   "fonte": "https://www.cabur.it/en/prodotto/isl0202ca10",
   "verificato": "2026-12-03",
   "nota": "peso non indicato; misure con i connettori, la scheda non dice quale è la larghezza"
  },
  {
   "marca": "Italweber",
   "modello": "1 stringa, 1 uscita (7851006S, 7851013S, 7851014, 7851017…, 7851018…)",
   "ingressi": "1 stringa",
   "w": 217,
   "h": 235,
   "p": 105,
   "fonte": "https://cdn.haitex.it/IT02435300591/img/511495.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso distributori; peso non indicato nel catalogo; misure H x L x P nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Italweber",
   "modello": "2 stringhe, 1 uscita (7852007, 7852011…, 7852013…, 7852015, 7852016, 7852017…)",
   "ingressi": "2 stringhe, 1 uscita",
   "w": 217,
   "h": 307,
   "p": 105,
   "fonte": "https://cdn.haitex.it/IT02435300591/img/511495.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso distributori; peso non indicato nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Italweber",
   "modello": "2 stringhe, 2 uscite (7852009F, 7852014F)",
   "ingressi": "2 stringhe, 2 uscite",
   "w": 409,
   "h": 307,
   "p": 150,
   "fonte": "https://cdn.haitex.it/IT02435300591/img/511495.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso distributori; peso non indicato nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Italweber",
   "modello": "2 stringhe, 2 uscite (7852009FC, 7852014FC, 7852014R1, 7852014P1)",
   "ingressi": "2 stringhe, 2 uscite",
   "w": 400,
   "h": 300,
   "p": 140,
   "fonte": "https://cdn.haitex.it/IT02435300591/img/511495.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso distributori; peso non indicato nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Italweber",
   "modello": "3 stringhe, 1 uscita (7853108…, 7853110…, 7853111…, 7853116, 7853117, 7853118)",
   "ingressi": "3 stringhe, 1 uscita",
   "w": 217,
   "h": 307,
   "p": 105,
   "fonte": "https://cdn.haitex.it/IT02435300591/img/511495.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso distributori; peso non indicato nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Italweber",
   "modello": "3 stringhe, 3 uscite (7853112, 7853112A, 7853106SR)",
   "ingressi": "3 stringhe, 3 uscite",
   "w": 400,
   "h": 300,
   "p": 140,
   "fonte": "https://cdn.haitex.it/IT02435300591/img/511495.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso distributori; peso non indicato nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Italweber",
   "modello": "3 stringhe, 3 uscite (7853106A, 7853106E, 7853106P)",
   "ingressi": "3 stringhe, 3 uscite",
   "w": 409,
   "h": 307,
   "p": 150,
   "fonte": "https://cdn.haitex.it/IT02435300591/img/511495.pdf",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso distributori; peso non indicato nel catalogo",
   "ufficiale": false
  },
  {
   "marca": "Italweber",
   "modello": "4 stringhe (7853069PBM)",
   "ingressi": "4 stringhe, 4 uscite",
   "w": 650,
   "h": 550,
   "p": 260,
   "fonte": "https://www.italweber.it/static/upload/products_schede_tecniche/4%20stringhe%20-%207853069PBM.pdf",
   "verificato": "2026-12-03",
   "nota": "peso non indicato; la scheda non dice quale misura è la larghezza"
  },
  {
   "marca": "Italweber",
   "modello": "5 stringhe (7854157E)",
   "ingressi": "5 stringhe, 5 uscite",
   "w": 450,
   "h": 550,
   "p": 230,
   "fonte": "https://www.italweber.it/static/upload/products_schede_tecniche/5%20stringhe%20-%207854157E.pdf",
   "verificato": "2026-12-03",
   "nota": "peso non indicato; la scheda non dice quale misura è la larghezza"
  },
  {
   "marca": "Italweber",
   "modello": "12 stringhe (7856052)",
   "ingressi": "12 stringhe",
   "w": 600,
   "h": 400,
   "p": 185,
   "fonte": "https://www.sonepar.it/catalog/it-it/products/italweber-spa-itw7856052-quadro-di-campo-12-stringhe-vers-32-000000000000472986",
   "verificato": "2026-12-03",
   "nota": "NON UFFICIALE – non proposto: catalogo trovato solo presso distributori; peso non indicato",
   "ufficiale": false
  },
  {
   "marca": "Weidmüller",
   "modello": "PVC DC 2I 2O 12MPP SPD1R EVO 11 (8000107558)",
   "ingressi": "24 stringhe, 12 MPPT",
   "w": 600,
   "h": 485,
   "p": 257,
   "kg": 19.25,
   "fonte": "https://datasheet.weidmueller.com/pdf/en/8000107558/scope/2",
   "verificato": "2026-12-04",
   "nota": "la scheda per i capitolati riporta 600 x 469,5 x 248,9 mm (L x H x P) per il solo contenitore"
  }
 ]
};
