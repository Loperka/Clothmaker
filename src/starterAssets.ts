import {
  CltmPack,
  GarmentGenderVariant,
  MannequinGender,
  StudioLayer,
  WardrobeItem,
} from './types';

function toSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

function makeLayeredSvgPair(
  x: number,
  y: number,
  w: number,
  h: number,
  fillMarkup: string,
  lineMarkup: string
): { fillSrc: string; lineSrc: string } {
  const fillSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}">${fillMarkup}</svg>`;
  const lineSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" fill="none" stroke-linecap="round" stroke-linejoin="round">${lineMarkup}</svg>`;
  return {
    fillSrc: toSvgDataUrl(fillSvg),
    lineSrc: toSvgDataUrl(lineSvg),
  };
}

function makeVariant(
  x: number,
  y: number,
  w: number,
  h: number,
  fillMarkup: string,
  lineMarkup: string
): GarmentGenderVariant {
  const pair = makeLayeredSvgPair(x, y, w, h, fillMarkup, lineMarkup);
  return {
    width: w,
    height: h,
    defaultX: x,
    defaultY: y,
    fillSrc: pair.fillSrc,
    lineSrc: pair.lineSrc,
  };
}

// ============================================================================
// ANATOMICAL 8-HEAD HUMAN MANNEQUINS (y=260 Crown -> y=2660 Soles, 300px/Head)
// 1H: 260-560 (Head) | 2H: 560-860 (Neck/Chest) | 3H: 860-1160 (Ribs/Waist/Navel)
// 4H: 1160-1460 (Pelvis/Crotch/Wrists) | 5H: 1460-1760 (Thighs/Fingertips)
// 6H: 1760-2060 (Knees) | 7H: 2060-2360 (Calves/Shins) | 8H: 2360-2660 (Ankles/Feet)
// ============================================================================

// --- MALE MANNEQUIN (Base_Male_v1): 2.13-head shoulders, athletic V-taper, narrower pelvis ---
const maleMannequinFill = `
  <!-- Full Anatomical Male Body Silhouette -->
  <path fill="#EEF1F6" d="
    M 942 544
    L 938 628
    C 904 654 838 676 758 696
    C 716 706 686 742 676 798
    C 666 854 662 938 656 1020
    C 650 1072 642 1108 634 1140
    C 620 1196 612 1265 604 1340
    L 592 1445
    C 578 1482 564 1528 566 1572
    C 568 1608 576 1648 588 1650
    C 598 1652 602 1624 606 1598
    L 612 1654 C 620 1664 630 1658 632 1638
    L 638 1594 L 642 1636 C 650 1642 658 1632 658 1612
    L 658 1554 C 668 1568 680 1564 684 1548
    C 688 1532 678 1502 666 1474
    L 660 1445
    C 678 1375 698 1285 718 1195
    C 728 1152 738 1126 742 1086
    C 758 1024 778 948 796 882
    C 804 948 814 1018 828 1094
    C 832 1126 832 1168 820 1222
    C 804 1286 792 1350 792 1425
    C 792 1525 804 1665 824 1810
    C 834 1882 840 1945 840 1995
    C 836 2045 824 2108 822 2178
    C 820 2258 836 2368 846 2475
    L 848 2528
    C 824 2566 784 2608 776 2638
    C 772 2656 802 2662 848 2662
    C 896 2662 924 2652 924 2632
    C 924 2602 914 2562 914 2526
    C 926 2430 946 2318 948 2215
    C 950 2145 940 2075 934 2000
    C 942 1942 958 1848 972 1742
    C 982 1652 988 1542 994 1468
    L 1006 1468
    C 1012 1542 1018 1652 1028 1742
    C 1042 1848 1058 1942 1066 2000
    C 1060 2075 1050 2145 1052 2215
    C 1054 2318 1074 2430 1086 2526
    C 1086 2562 1076 2602 1076 2632
    C 1076 2652 1104 2662 1152 2662
    C 1198 2662 1228 2656 1224 2638
    C 1216 2608 1176 2566 1152 2528
    L 1154 2475
    C 1164 2368 1180 2258 1178 2178
    C 1176 2108 1164 2045 1160 1995
    C 1160 1945 1166 1882 1176 1810
    C 1196 1665 1208 1525 1208 1425
    C 1208 1350 1196 1286 1180 1222
    C 1168 1168 1168 1126 1172 1094
    C 1186 1018 1196 948 1204 882
    C 1222 948 1242 1024 1258 1086
    C 1262 1126 1272 1152 1282 1195
    C 1302 1285 1322 1375 1340 1445
    L 1334 1474
    C 1322 1502 1312 1532 1316 1548
    C 1320 1564 1332 1568 1342 1554
    L 1342 1612 C 1342 1632 1350 1642 1358 1636
    L 1362 1594 L 1368 1638 C 1370 1658 1380 1664 1388 1654
    L 1394 1598 C 1398 1624 1402 1652 1412 1650
    C 1424 1648 1432 1608 1434 1572
    C 1436 1528 1422 1482 1408 1445
    L 1396 1340
    C 1388 1265 1380 1196 1366 1140
    C 1358 1108 1350 1072 1344 1020
    C 1338 938 1334 854 1324 798
    C 1314 742 1284 706 1242 696
    C 1162 676 1096 654 1062 628
    L 1058 544 Z
  "/>
  <!-- Cranium & Sculpted Male Jaw -->
  <path fill="#F4F6FA" d="
    M 1000 260
    C 1062 260 1102 304 1102 376
    C 1102 426 1092 476 1076 508
    C 1062 536 1034 558 1000 560
    C 966 558 938 536 924 508
    C 908 476 898 426 898 376
    C 898 304 938 260 1000 260 Z
  "/>
  <!-- Anatomical Ears -->
  <path fill="#E6EAF2" d="M 898 396 C 884 396 882 434 892 458 C 896 468 904 466 906 456 Z"/>
  <path fill="#E6EAF2" d="M 1102 396 C 1116 396 1118 434 1108 458 C 1104 468 1096 466 1094 456 Z"/>
`;

const maleMannequinLine = `
  <!-- Sculptural Studio Shading Planes (Neck, Pecs, Obliques, Pelvis, Knees) -->
  <path fill="rgba(78,92,118,0.13)" d="M 941 552 Q 1000 594 1059 552 L 1060 618 Q 1000 648 940 618 Z"/>
  <path fill="rgba(78,92,118,0.08)" d="M 832 872 Q 912 910 996 878 L 996 904 Q 912 932 836 894 Z"/>
  <path fill="rgba(78,92,118,0.08)" d="M 1168 872 Q 1088 910 1004 878 L 1004 904 Q 1088 932 1164 894 Z"/>
  <path fill="rgba(78,92,118,0.07)" d="M 822 1280 Q 912 1358 1000 1448 Q 1088 1358 1178 1280 L 1168 1340 Q 1082 1418 1000 1466 Q 918 1418 832 1340 Z"/>

  <!-- Main Male Body Outline -->
  <path stroke="#232732" stroke-width="5.8" d="
    M 942 544
    L 938 628
    C 904 654 838 676 758 696
    C 716 706 686 742 676 798
    C 666 854 662 938 656 1020
    C 650 1072 642 1108 634 1140
    C 620 1196 612 1265 604 1340
    L 592 1445
    C 578 1482 564 1528 566 1572
    C 568 1608 576 1648 588 1650
    C 598 1652 602 1624 606 1598
    L 612 1654 C 620 1664 630 1658 632 1638
    L 638 1594 L 642 1636 C 650 1642 658 1632 658 1612
    L 658 1554 C 668 1568 680 1564 684 1548
    C 688 1532 678 1502 666 1474
    L 660 1445
    C 678 1375 698 1285 718 1195
    C 728 1152 738 1126 742 1086
    C 758 1024 778 948 796 882
    C 804 948 814 1018 828 1094
    C 832 1126 832 1168 820 1222
    C 804 1286 792 1350 792 1425
    C 792 1525 804 1665 824 1810
    C 834 1882 840 1945 840 1995
    C 836 2045 824 2108 822 2178
    C 820 2258 836 2368 846 2475
    L 848 2528
    C 824 2566 784 2608 776 2638
    C 772 2656 802 2662 848 2662
    C 896 2662 924 2652 924 2632
    C 924 2602 914 2562 914 2526
    C 926 2430 946 2318 948 2215
    C 950 2145 940 2075 934 2000
    C 942 1942 958 1848 972 1742
    C 982 1652 988 1542 994 1468
    L 1006 1468
    C 1012 1542 1018 1652 1028 1742
    C 1042 1848 1058 1942 1066 2000
    C 1060 2075 1050 2145 1052 2215
    C 1054 2318 1074 2430 1086 2526
    C 1086 2562 1076 2602 1076 2632
    C 1076 2652 1104 2662 1152 2662
    C 1198 2662 1228 2656 1224 2638
    C 1216 2608 1176 2566 1152 2528
    L 1154 2475
    C 1164 2368 1180 2258 1178 2178
    C 1176 2108 1164 2045 1160 1995
    C 1160 1945 1166 1882 1176 1810
    C 1196 1665 1208 1525 1208 1425
    C 1208 1350 1196 1286 1180 1222
    C 1168 1168 1168 1126 1172 1094
    C 1186 1018 1196 948 1204 882
    C 1222 948 1242 1024 1258 1086
    C 1262 1126 1272 1152 1282 1195
    C 1302 1285 1322 1375 1340 1445
    L 1334 1474
    C 1322 1502 1312 1532 1316 1548
    C 1320 1564 1332 1568 1342 1554
    L 1342 1612 C 1342 1632 1350 1642 1358 1636
    L 1362 1594 L 1368 1638 C 1370 1658 1380 1664 1388 1654
    L 1394 1598 C 1398 1624 1402 1652 1412 1650
    C 1424 1648 1432 1608 1434 1572
    C 1436 1528 1422 1482 1408 1445
    L 1396 1340
    C 1388 1265 1380 1196 1366 1140
    C 1358 1108 1350 1072 1344 1020
    C 1338 938 1334 854 1324 798
    C 1314 742 1284 706 1242 696
    C 1162 676 1096 654 1062 628
    L 1058 544
  "/>

  <!-- Head & Ears Ink -->
  <path stroke="#232732" stroke-width="5.8" d="
    M 1000 260
    C 1062 260 1102 304 1102 376
    C 1102 426 1092 476 1076 508
    C 1062 536 1034 558 1000 560
    C 966 558 938 536 924 508
    C 908 476 898 426 898 376
    C 898 304 938 260 1000 260 Z
  "/>
  <path stroke="#232732" stroke-width="4.5" d="M 898 398 C 884 400 882 434 892 458 C 896 468 904 464 906 454"/>
  <path stroke="#232732" stroke-width="4.5" d="M 1102 398 C 1116 400 1118 434 1108 458 C 1104 468 1096 464 1094 454"/>

  <!-- Academic Anatomical Landmarks (Loomis Face Cross, Sternocleidomastoid, Clavicles, Pecs, Abs, Knees, Ankles) -->
  <path stroke="#98A2B5" stroke-width="2.2" d="M 1000 266 L 1000 556"/>
  <path stroke="#98A2B5" stroke-width="2.2" d="M 902 412 Q 1000 422 1098 412"/>
  <path stroke="#98A2B5" stroke-width="1.8" d="M 944 474 Q 1000 480 1056 474 M 962 512 Q 1000 518 1038 512"/>
  <!-- Neck Tendons & Clavicles -->
  <path stroke="#7E889C" stroke-width="2.6" d="M 950 584 Q 982 652 996 686 M 1050 584 Q 1018 652 1004 686"/>
  <path stroke="#6F798D" stroke-width="3.2" d="M 760 704 Q 885 718 986 690 M 1240 704 Q 1115 718 1014 690"/>
  <!-- Deltoid & Pectoral Anatomy -->
  <path stroke="#7C869B" stroke-width="2.8" d="M 786 782 C 790 835 806 878 852 886 C 912 894 974 888 996 862"/>
  <path stroke="#7C869B" stroke-width="2.8" d="M 1214 782 C 1210 835 1194 878 1148 886 C 1088 894 1026 888 1004 862"/>
  <!-- Ribcage Arch, Linea Alba & Navel -->
  <path stroke="#A1AAB9" stroke-width="2.2" stroke-dasharray="9 9" d="M 1000 692 L 1000 1448"/>
  <path stroke="#8F99AC" stroke-width="2.4" d="M 908 1012 Q 1000 946 1092 1012"/>
  <path stroke="#7C869B" stroke-width="2.8" d="M 994 1152 Q 1000 1162 1006 1152"/>
  <!-- Iliac Crest / Pelvis Guides -->
  <path stroke="#8F99AC" stroke-width="2.4" d="M 836 1216 Q 896 1318 968 1406 M 1164 1216 Q 1104 1318 1032 1406"/>
  <!-- Kneecaps (Patella at 6H y=1995) & Shin Line -->
  <path stroke="#7E889C" stroke-width="2.8" d="M 858 1974 Q 888 1958 916 1974 M 862 2016 Q 888 2032 914 2016"/>
  <path stroke="#7E889C" stroke-width="2.8" d="M 1142 1974 Q 1112 1958 1084 1974 M 1138 2016 Q 1112 2032 1086 2016"/>
  <!-- Ankle Malleoli & Toe Line -->
  <path stroke="#8A94A8" stroke-width="2.4" d="M 852 2524 Q 882 2514 910 2518 M 1148 2524 Q 1118 2514 1090 2518"/>
  <path stroke="#6B7487" stroke-width="2.2" d="M 792 2634 Q 852 2644 912 2634 M 1208 2634 Q 1148 2644 1088 2634"/>
`;

// --- FEMALE MANNEQUIN (Base_Female_v1): 1.72-head shoulders, graceful cinched waist, full iliac hips ---
const femaleMannequinFill = `
  <!-- Full Anatomical Female Body Silhouette (8 Heads: y=260..2660) -->
  <path fill="#EEF1F6" d="
    M 956 544
    L 954 636
    C 922 664 866 686 800 708
    C 764 720 744 756 736 806
    C 726 868 718 946 708 1024
    C 700 1078 692 1114 684 1144
    C 672 1196 664 1266 656 1344
    L 648 1438
    C 634 1474 624 1518 628 1562
    C 632 1598 640 1630 650 1632
    C 658 1634 662 1608 666 1584
    L 672 1634 C 678 1642 686 1636 688 1618
    L 694 1578 L 698 1614 C 704 1620 712 1612 712 1592
    L 712 1540 C 722 1552 732 1546 734 1532
    C 736 1518 728 1492 716 1466
    L 708 1438
    C 726 1368 744 1280 760 1192
    C 770 1148 780 1120 784 1082
    C 798 1018 814 944 834 880
    C 844 934 858 1004 866 1068
    C 870 1094 866 1126 848 1172
    C 818 1244 776 1326 772 1418
    C 768 1524 794 1670 826 1818
    C 840 1888 850 1948 852 1995
    C 848 2046 838 2108 836 2178
    C 836 2260 854 2372 868 2480
    L 872 2530
    C 852 2570 822 2612 818 2640
    C 816 2656 842 2662 878 2662
    C 916 2662 938 2652 938 2634
    C 938 2606 926 2566 924 2528
    C 938 2432 956 2318 958 2218
    C 960 2148 948 2076 940 1998
    C 950 1938 966 1844 980 1738
    C 988 1648 994 1540 996 1464
    L 1004 1464
    C 1006 1540 1012 1648 1020 1738
    C 1034 1844 1050 1938 1060 1998
    C 1052 2076 1040 2148 1042 2218
    C 1044 2318 1062 2432 1076 2528
    C 1074 2566 1062 2606 1062 2634
    C 1062 2652 1084 2662 1122 2662
    C 1158 2662 1184 2656 1182 2640
    C 1178 2612 1148 2570 1128 2530
    L 1132 2480
    C 1146 2372 1164 2260 1164 2178
    C 1162 2108 1152 2046 1148 1995
    C 1150 1948 1160 1888 1174 1818
    C 1206 1670 1232 1524 1228 1418
    C 1224 1326 1182 1244 1152 1172
    C 1134 1126 1130 1094 1134 1068
    C 1142 1004 1156 934 1166 880
    C 1186 944 1202 1018 1216 1082
    C 1220 1120 1230 1148 1240 1192
    C 1256 1280 1274 1368 1292 1438
    L 1284 1466
    C 1272 1492 1264 1518 1266 1532
    C 1268 1546 1278 1552 1288 1540
    L 1288 1592 C 1288 1612 1296 1620 1302 1614
    L 1306 1578 L 1312 1618 C 1314 1636 1322 1642 1328 1634
    L 1334 1584 C 1338 1608 1342 1634 1350 1632
    C 1360 1630 1368 1598 1372 1562
    C 1376 1518 1366 1474 1352 1438
    L 1344 1344
    C 1336 1266 1328 1196 1316 1144
    C 1308 1114 1300 1078 1292 1024
    C 1282 946 1274 868 1264 806
    C 1256 756 1236 720 1200 708
    C 1134 686 1078 664 1046 636
    L 1044 544 Z
  "/>
  <!-- Graceful Oval Female Head -->
  <path fill="#F4F6FA" d="
    M 1000 264
    C 1058 264 1094 308 1094 378
    C 1094 428 1084 476 1064 510
    C 1046 540 1024 556 1000 558
    C 976 556 954 540 936 510
    C 916 476 906 428 906 378
    C 906 308 942 264 1000 264 Z
  "/>
  <!-- Delicate Ears -->
  <path fill="#E6EAF2" d="M 906 400 C 894 402 892 434 900 454 C 904 462 910 460 912 452 Z"/>
  <path fill="#E6EAF2" d="M 1094 400 C 1106 402 1108 434 1100 454 C 1096 462 1090 460 1088 452 Z"/>
`;

const femaleMannequinLine = `
  <!-- Soft Sculptural Anatomical Shading -->
  <path fill="rgba(78,92,118,0.12)" d="M 955 552 Q 1000 588 1045 552 L 1046 618 Q 1000 644 954 618 Z"/>
  <path fill="rgba(78,92,118,0.08)" d="M 852 938 C 874 988 946 994 984 944 C 956 1008 876 1010 848 962 Z"/>
  <path fill="rgba(78,92,118,0.08)" d="M 1148 938 C 1126 988 1054 994 1016 944 C 1044 1008 1124 1010 1152 962 Z"/>
  <path fill="rgba(78,92,118,0.07)" d="M 808 1280 Q 904 1362 1000 1446 Q 1096 1362 1192 1280 L 1180 1338 Q 1090 1420 1000 1464 Q 910 1420 820 1338 Z"/>

  <!-- Main Female Body Outline -->
  <path stroke="#232732" stroke-width="5.6" d="
    M 956 544
    L 954 636
    C 922 664 866 686 800 708
    C 764 720 744 756 736 806
    C 726 868 718 946 708 1024
    C 700 1078 692 1114 684 1144
    C 672 1196 664 1266 656 1344
    L 648 1438
    C 634 1474 624 1518 628 1562
    C 632 1598 640 1630 650 1632
    C 658 1634 662 1608 666 1584
    L 672 1634 C 678 1642 686 1636 688 1618
    L 694 1578 L 698 1614 C 704 1620 712 1612 712 1592
    L 712 1540 C 722 1552 732 1546 734 1532
    C 736 1518 728 1492 716 1466
    L 708 1438
    C 726 1368 744 1280 760 1192
    C 770 1148 780 1120 784 1082
    C 798 1018 814 944 834 880
    C 844 934 858 1004 866 1068
    C 870 1094 866 1126 848 1172
    C 818 1244 776 1326 772 1418
    C 768 1524 794 1670 826 1818
    C 840 1888 850 1948 852 1995
    C 848 2046 838 2108 836 2178
    C 836 2260 854 2372 868 2480
    L 872 2530
    C 852 2570 822 2612 818 2640
    C 816 2656 842 2662 878 2662
    C 916 2662 938 2652 938 2634
    C 938 2606 926 2566 924 2528
    C 938 2432 956 2318 958 2218
    C 960 2148 948 2076 940 1998
    C 950 1938 966 1844 980 1738
    C 988 1648 994 1540 996 1464
    L 1004 1464
    C 1006 1540 1012 1648 1020 1738
    C 1034 1844 1050 1938 1060 1998
    C 1052 2076 1040 2148 1042 2218
    C 1044 2318 1062 2432 1076 2528
    C 1074 2566 1062 2606 1062 2634
    C 1062 2652 1084 2662 1122 2662
    C 1158 2662 1184 2656 1182 2640
    C 1178 2612 1148 2570 1128 2530
    L 1132 2480
    C 1146 2372 1164 2260 1164 2178
    C 1162 2108 1152 2046 1148 1995
    C 1150 1948 1160 1888 1174 1818
    C 1206 1670 1232 1524 1228 1418
    C 1224 1326 1182 1244 1152 1172
    C 1134 1126 1130 1094 1134 1068
    C 1142 1004 1156 934 1166 880
    C 1186 944 1202 1018 1216 1082
    C 1220 1120 1230 1148 1240 1192
    C 1256 1280 1274 1368 1292 1438
    L 1284 1466
    C 1272 1492 1264 1518 1266 1532
    C 1268 1546 1278 1552 1288 1540
    L 1288 1592 C 1288 1612 1296 1620 1302 1614
    L 1306 1578 L 1312 1618 C 1314 1636 1322 1642 1328 1634
    L 1334 1584 C 1338 1608 1342 1634 1350 1632
    C 1360 1630 1368 1598 1372 1562
    C 1376 1518 1366 1474 1352 1438
    L 1344 1344
    C 1336 1266 1328 1196 1316 1144
    C 1308 1114 1300 1078 1292 1024
    C 1282 946 1274 868 1264 806
    C 1256 756 1236 720 1200 708
    C 1134 686 1078 664 1046 636
    L 1044 544
  "/>

  <!-- Head & Ears Ink -->
  <path stroke="#232732" stroke-width="5.6" d="
    M 1000 264
    C 1058 264 1094 308 1094 378
    C 1094 428 1084 476 1064 510
    C 1046 540 1024 556 1000 558
    C 976 556 954 540 936 510
    C 916 476 906 428 906 378
    C 906 308 942 264 1000 264 Z
  "/>
  <path stroke="#232732" stroke-width="4.2" d="M 906 402 C 894 404 892 434 900 454 C 904 462 910 458 912 450"/>
  <path stroke="#232732" stroke-width="4.2" d="M 1094 402 C 1106 404 1108 434 1100 454 C 1096 462 1090 458 1088 450"/>

  <!-- Academic Anatomical Landmarks (Face Cross, Collarbones, Bust Contour, Hourglass Waist, Pelvis, Knees) -->
  <path stroke="#98A2B5" stroke-width="2.2" d="M 1000 270 L 1000 554"/>
  <path stroke="#98A2B5" stroke-width="2.2" d="M 910 414 Q 1000 422 1090 414"/>
  <path stroke="#98A2B5" stroke-width="1.8" d="M 950 474 Q 1000 480 1050 474 M 966 510 Q 1000 516 1034 510"/>
  <!-- Delicate Clavicles & Neck Line -->
  <path stroke="#7E889C" stroke-width="2.4" d="M 962 590 Q 986 654 996 688 M 1038 590 Q 1014 654 1004 688"/>
  <path stroke="#6F798D" stroke-width="3" d="M 806 716 Q 906 724 988 694 M 1194 716 Q 1094 724 1012 694"/>
  <!-- Sculptural Bust Contour -->
  <path stroke="#6F798D" stroke-width="3" d="M 848 886 C 846 958 906 992 962 968 C 982 958 992 932 992 908"/>
  <path stroke="#6F798D" stroke-width="3" d="M 1152 886 C 1154 958 1094 992 1038 968 C 1018 958 1008 932 1008 908"/>
  <!-- Plumb Line, Waist & Navel -->
  <path stroke="#A1AAB9" stroke-width="2" stroke-dasharray="9 9" d="M 1000 698 L 1000 1444"/>
  <path stroke="#98A2B5" stroke-width="2.2" d="M 870 1084 Q 1000 1098 1130 1084"/>
  <path stroke="#7C869B" stroke-width="2.6" d="M 995 1142 Q 1000 1152 1005 1142"/>
  <!-- Pelvis & Knees -->
  <path stroke="#8F99AC" stroke-width="2.4" d="M 832 1228 Q 904 1334 974 1412 M 1168 1228 Q 1096 1334 1026 1412"/>
  <path stroke="#7E889C" stroke-width="2.6" d="M 868 1974 Q 896 1960 924 1974 M 872 2014 Q 896 2028 920 2014"/>
  <path stroke="#7E889C" stroke-width="2.6" d="M 1132 1974 Q 1104 1960 1076 1974 M 1128 2014 Q 1104 2028 1080 2014"/>
  <!-- Ankle Malleoli & Toe Line -->
  <path stroke="#8A94A8" stroke-width="2.2" d="M 874 2526 Q 898 2516 922 2520 M 1126 2526 Q 1102 2516 1078 2520"/>
  <path stroke="#6B7487" stroke-width="2" d="M 830 2636 Q 878 2644 926 2636 M 1170 2636 Q 1122 2644 1074 2636"/>
`;

const maleMannequinAssets = makeLayeredSvgPair(500, 210, 1000, 2500, maleMannequinFill, maleMannequinLine);
const femaleMannequinAssets = makeLayeredSvgPair(500, 210, 1000, 2500, femaleMannequinFill, femaleMannequinLine);

export const MALE_MANNEQUIN_LAYER: StudioLayer = {
  id: 'layer_base_mannequin',
  itemId: 'base_male_v1',
  name: 'Манекен (Мужчина)',
  slot: 'base',
  x: 500,
  y: 210,
  width: 1000,
  height: 2500,
  scale: 100,
  rotation: 0,
  opacity: 100,
  flipX: false,
  flipY: false,
  color: '#EEF1F6',
  visible: true,
  locked: true,
  isBase: true,
  appliedGender: 'male',
  fillSrc: maleMannequinAssets.fillSrc,
  lineSrc: maleMannequinAssets.lineSrc,
};

export const FEMALE_MANNEQUIN_LAYER: StudioLayer = {
  id: 'layer_base_mannequin',
  itemId: 'base_female_v1',
  name: 'Манекен (Женщина)',
  slot: 'base',
  x: 500,
  y: 210,
  width: 1000,
  height: 2500,
  scale: 100,
  rotation: 0,
  opacity: 100,
  flipX: false,
  flipY: false,
  color: '#EEF1F6',
  visible: true,
  locked: true,
  isBase: true,
  appliedGender: 'female',
  fillSrc: femaleMannequinAssets.fillSrc,
  lineSrc: femaleMannequinAssets.lineSrc,
};

export const BASE_MANNEQUIN_LAYER: StudioLayer = MALE_MANNEQUIN_LAYER;

export function getBaseMannequinLayer(gender: MannequinGender): StudioLayer {
  return gender === 'female' ? { ...FEMALE_MANNEQUIN_LAYER } : { ...MALE_MANNEQUIN_LAYER };
}

export function getMannequinName(gender: MannequinGender): string {
  return gender === 'female' ? 'Base_Female_v1' : 'Base_Male_v1';
}

// ============================================================================
// GENDER-ADAPTIVE GARMENT BUILDERS (Tailored cuts for Male & Female proportions)
// ============================================================================

// 1. ОВЕРСАЙЗ ДЖИНСОВКА (Open Denim Jacket — Dual M/F cut)
function buildDenimJacketVariant(gender: MannequinGender): GarmentGenderVariant {
  const isF = gender === 'female';
  const shL = isF ? 768 : 716;
  const shR = 2000 - shL;
  const slOutL = isF ? 626 : 566;
  const slOutR = 2000 - slOutL;
  const slInL = isF ? 726 : 676;
  const slInR = 2000 - slInL;
  const armpitL = isF ? 812 : 776;
  const armpitR = 2000 - armpitL;
  const waistL = isF ? 836 : 784;
  const waistR = 2000 - waistL;
  const hemY = isF ? 1310 : 1384;
  const hemL = isF ? 808 : 778;
  const hemR = 2000 - hemL;
  const cuffY = isF ? 1405 : 1425;

  return makeVariant(
    520,
    620,
    960,
    860,
    `
    <path fill="#FFFFFF" d="
      M 930 648 L 866 672 L ${shL} 704
      C ${shL - 54} 726 ${slOutL + 44} 810 ${slOutL + 22} 954 L ${slOutL + 4} 1210 L ${slOutL} ${cuffY}
      L ${slInL} ${cuffY + 14} L ${slInL + 28} 1200 L ${armpitL} 934
      Q ${waistL} 1110 ${hemL} ${hemY} L 922 ${hemY + 8} L 936 815 L 930 648 Z
    "/>
    <path fill="#FFFFFF" d="
      M 1070 648 L 1134 672 L ${shR} 704
      C ${shR + 54} 726 ${slOutR - 44} 810 ${slOutR - 22} 954 L ${slOutR - 4} 1210 L ${slOutR} ${cuffY}
      L ${slInR} ${cuffY + 14} L ${slInR - 28} 1200 L ${armpitR} 934
      Q ${waistR} 1110 ${hemR} ${hemY} L 1078 ${hemY + 8} L 1064 815 L 1070 648 Z
    "/>
    `,
    `
    <path fill="rgba(16,22,34,0.17)" d="M ${armpitL} 934 L ${slInL + 28} 1200 L ${slInL} ${cuffY + 14} L ${slInL - 36} ${cuffY + 6} L ${slInL + 4} 1170 L ${armpitL - 22} 900 Z"/>
    <path fill="rgba(16,22,34,0.17)" d="M ${armpitR} 934 L ${slInR - 28} 1200 L ${slInR} ${cuffY + 14} L ${slInR + 36} ${cuffY + 6} L ${slInR - 4} 1170 L ${armpitR + 22} 900 Z"/>
    <path fill="rgba(16,22,34,0.14)" d="M ${hemL} ${hemY - 54} L 922 ${hemY - 46} L 922 ${hemY + 8} L ${hemL} ${hemY} Z"/>
    <path fill="rgba(16,22,34,0.14)" d="M ${hemR} ${hemY - 54} L 1078 ${hemY - 46} L 1078 ${hemY + 8} L ${hemR} ${hemY} Z"/>
    <path stroke="#1A1D24" stroke-width="7" d="
      M 930 648 L 866 672 L ${shL} 704
      C ${shL - 54} 726 ${slOutL + 44} 810 ${slOutL + 22} 954 L ${slOutL + 4} 1210 L ${slOutL} ${cuffY}
      L ${slInL} ${cuffY + 14} L ${slInL + 28} 1200 L ${armpitL} 934
      Q ${waistL} 1110 ${hemL} ${hemY} L 922 ${hemY + 8} L 936 815 L 930 648 Z
    "/>
    <path stroke="#1A1D24" stroke-width="7" d="
      M 1070 648 L 1134 672 L ${shR} 704
      C ${shR + 54} 726 ${slOutR - 44} 810 ${slOutR - 22} 954 L ${slOutR - 4} 1210 L ${slOutR} ${cuffY}
      L ${slInR} ${cuffY + 14} L ${slInR - 28} 1200 L ${armpitR} 934
      Q ${waistR} 1110 ${hemR} ${hemY} L 1078 ${hemY + 8} L 1064 815 L 1070 648 Z
    "/>
    <!-- Lapels & Panel Seams -->
    <path stroke="#1A1D24" stroke-width="5.5" d="M 930 648 L 866 734 L 916 812 L 936 776"/>
    <path stroke="#1A1D24" stroke-width="5.5" d="M 1070 648 L 1134 734 L 1084 812 L 1064 776"/>
    <path stroke="#1A1D24" stroke-width="4.2" d="M 892 780 Q ${isF ? 898 : 890} 1050 886 ${hemY + 4} M ${armpitL + 26} 772 Q ${waistL + 26} 1060 ${hemL + 26} ${hemY}"/>
    <path stroke="#1A1D24" stroke-width="4.2" d="M 1108 780 Q ${isF ? 1102 : 1110} 1050 1114 ${hemY + 4} M ${armpitR - 26} 772 Q ${waistR - 26} 1060 ${hemR - 26} ${hemY}"/>
    <!-- Chest Pockets -->
    <path stroke="#1A1D24" stroke-width="4.8" d="M ${armpitL + 16} 875 L 902 875 L 896 994 L ${armpitL + 20} 994 Z"/>
    <path stroke="#1A1D24" stroke-width="4.5" d="M ${armpitL + 14} 875 L ${(armpitL + 918) / 2} 910 L 904 875"/>
    <path stroke="#1A1D24" stroke-width="4.8" d="M ${armpitR - 16} 875 L 1098 875 L 1104 994 L ${armpitR - 20} 994 Z"/>
    <path stroke="#1A1D24" stroke-width="4.5" d="M ${armpitR - 14} 875 L ${(armpitR + 1082) / 2} 910 L 1096 875"/>
    <!-- Dropped Shoulder & Cuffs -->
    <path stroke="#1A1D24" stroke-width="5" d="M ${shL + 18} 706 Q ${armpitL + 8} 810 ${armpitL} 934"/>
    <path stroke="#1A1D24" stroke-width="5" d="M ${shR - 18} 706 Q ${armpitR - 8} 810 ${armpitR} 934"/>
    <path stroke="#1A1D24" stroke-width="5" d="M ${slOutL + 8} ${cuffY - 58} L ${slInL + 8} ${cuffY - 42} M ${slOutR - 8} ${cuffY - 58} L ${slInR - 8} ${cuffY - 42}"/>
    <path stroke="#1A1D24" stroke-width="4.2" d="M ${hemL} ${hemY - 50} L 922 ${hemY - 42} M ${hemR} ${hemY - 50} L 1078 ${hemY - 42}"/>
    <circle cx="${(armpitL + 918) / 2}" cy="898" r="6" fill="#C4A06A" stroke="#1A1D24" stroke-width="2.5"/>
    <circle cx="${(armpitR + 1082) / 2}" cy="898" r="6" fill="#C4A06A" stroke="#1A1D24" stroke-width="2.5"/>
    <circle cx="908" cy="1050" r="5.5" fill="#C4A06A" stroke="#1A1D24" stroke-width="2.5"/>
    <circle cx="906" cy="1170" r="5.5" fill="#C4A06A" stroke="#1A1D24" stroke-width="2.5"/>
    <circle cx="904" cy="${hemY - 22}" r="5.5" fill="#C4A06A" stroke="#1A1D24" stroke-width="2.5"/>
    `
  );
}

// 2. ХУДИ С КАПЮШОНОМ (Urban Hoodie — Dual M/F cut)
function buildHoodieVariant(gender: MannequinGender): GarmentGenderVariant {
  const isF = gender === 'female';
  const shL = isF ? 788 : 742;
  const shR = 2000 - shL;
  const slOutL = isF ? 648 : 588;
  const slOutR = 2000 - slOutL;
  const slInL = isF ? 726 : 676;
  const slInR = 2000 - slInL;
  const armpitL = isF ? 824 : 792;
  const armpitR = 2000 - armpitL;
  const waistL = isF ? 854 : 810;
  const waistR = 2000 - waistL;
  const hemL = isF ? 806 : 796;
  const hemR = 2000 - hemL;
  const hemY = isF ? 1365 : 1418;
  const cuffY = isF ? 1408 : 1426;

  return makeVariant(
    555,
    595,
    890,
    870,
    `
    <path fill="#FFFFFF" d="
      M 926 620 C 896 632 878 668 878 702
      L ${shL} 722 C ${shL - 46} 742 ${slOutL + 40} 816 ${slOutL + 22} 944 L ${slOutL + 6} 1205 L ${slOutL} ${cuffY}
      L ${slInL} ${cuffY + 10} L ${slInL + 26} 1185 L ${armpitL} 924
      Q ${waistL} 1100 ${hemL} ${hemY} C 875 ${hemY + 26} 1125 ${hemY + 26} ${hemR} ${hemY}
      Q ${waistR} 1100 ${armpitR} 924 L ${slInR - 26} 1185 L ${slInR} ${cuffY + 10} L ${slOutR} ${cuffY}
      L ${slOutR - 6} 1205 L ${slOutR - 22} 944 C ${slOutR - 40} 816 ${shR + 46} 742 ${shR} 722
      L 1122 702 C 1122 668 1104 632 1074 620
      C 1044 646 1028 682 1000 698 C 972 682 956 646 926 620 Z
    "/>
    `,
    `
    <path fill="rgba(22,18,14,0.2)" d="M 924 634 C 950 668 974 704 1000 712 C 1026 704 1050 668 1076 634 C 1086 674 1068 742 1000 755 C 932 742 914 674 924 634 Z"/>
    <path fill="rgba(22,18,14,0.14)" d="M ${hemL} ${hemY - 52} Q 1000 ${hemY - 26} ${hemR} ${hemY - 52} L ${hemR} ${hemY} Q 1000 ${hemY + 26} ${hemL} ${hemY} Z"/>
    <path stroke="#1A1D24" stroke-width="7" d="
      M 926 620 C 896 632 878 668 878 702
      L ${shL} 722 C ${shL - 46} 742 ${slOutL + 40} 816 ${slOutL + 22} 944 L ${slOutL + 6} 1205 L ${slOutL} ${cuffY}
      L ${slInL} ${cuffY + 10} L ${slInL + 26} 1185 L ${armpitL} 924
      Q ${waistL} 1100 ${hemL} ${hemY} C 875 ${hemY + 26} 1125 ${hemY + 26} ${hemR} ${hemY}
      Q ${waistR} 1100 ${armpitR} 924 L ${slInR - 26} 1185 L ${slInR} ${cuffY + 10} L ${slOutR} ${cuffY}
      L ${slOutR - 6} 1205 L ${slOutR - 22} 944 C ${slOutR - 40} 816 ${shR + 46} 742 ${shR} 722
      L 1122 702 C 1122 668 1104 632 1074 620
      C 1044 646 1028 682 1000 698 C 972 682 956 646 926 620 Z
    "/>
    <path stroke="#1A1D24" stroke-width="5.5" d="M 878 702 C 892 752 940 786 1000 788 C 1060 786 1108 752 1122 702"/>
    <path stroke="#1A1D24" stroke-width="4.2" d="M 914 662 Q 952 732 1000 738 Q 1048 732 1086 662"/>
    <!-- Drawstrings -->
    <path stroke="#1A1D24" stroke-width="4.6" d="M 968 754 C 962 830 966 896 964 962 M 1032 754 C 1038 830 1034 896 1036 962"/>
    <rect x="959" y="956" width="10" height="20" rx="3" fill="#323642" stroke="#1A1D24" stroke-width="2.5"/>
    <rect x="1031" y="956" width="10" height="20" rx="3" fill="#323642" stroke="#1A1D24" stroke-width="2.5"/>
    <!-- Kangaroo Pocket & Hem -->
    <path stroke="#1A1D24" stroke-width="4.8" d="M ${isF ? 912 : 904} ${hemY - 260} L ${isF ? 1088 : 1096} ${hemY - 260} L ${isF ? 1124 : 1136} ${hemY - 165} L ${isF ? 1114 : 1124} ${hemY - 70} L ${isF ? 886 : 876} ${hemY - 70} L ${isF ? 876 : 864} ${hemY - 165} Z"/>
    <path stroke="#1A1D24" stroke-width="4.8" d="M ${hemL} ${hemY - 52} Q 1000 ${hemY - 26} ${hemR} ${hemY - 52}"/>
    <path stroke="#1A1D24" stroke-width="4.2" d="M ${slOutL + 8} ${cuffY - 46} L ${slInL + 6} ${cuffY - 38} M ${slOutR - 8} ${cuffY - 46} L ${slInR - 6} ${cuffY - 38}"/>
    ${isF ? `<path stroke="#1A1D24" stroke-width="3.6" opacity="0.45" d="M 862 965 Q 920 1005 975 972 M 1138 965 Q 1080 1005 1025 972"/>` : ''}
    `
  );
}

// 3. КАРГО БРЮКИ (Cargo Pants — Dual M/F cut aligned to 8-head waist/hips/ankles y=2525)
function buildCargoPantsVariant(gender: MannequinGender): GarmentGenderVariant {
  const isF = gender === 'female';
  const topY = isF ? 1190 : 1248;
  const waistL = isF ? 836 : 806;
  const waistR = 2000 - waistL;
  const hipL = isF ? 752 : 776;
  const hipR = 2000 - hipL;
  const ankleOutL = isF ? 836 : 816;
  const ankleOutR = 2000 - ankleOutL;
  const ankleInL = isF ? 948 : 936;
  const ankleInR = 2000 - ankleInL;

  return makeVariant(
    710,
    1175,
    580,
    1375,
    `
    <path fill="#FFFFFF" d="
      M ${waistL} ${topY} Q 1000 ${topY + 26} ${waistR} ${topY}
      C ${hipR} ${topY + 130} ${hipR + 8} 1520 ${hipR} 1680
      L ${hipR + 12} 1870 L ${hipR - 8} 1980 L ${ankleOutR + 16} 2250 L ${ankleOutR + 8} 2480 L ${ankleOutR - 10} 2528
      L ${ankleInR} 2528 L ${ankleInR - 8} 2450 L ${ankleInR - 22} 2140 L 1044 1850 L 1000 1545
      L 956 1850 L ${ankleInL + 22} 2140 L ${ankleInL + 8} 2450 L ${ankleInL} 2528
      L ${ankleOutL + 10} 2528 L ${ankleOutL - 8} 2480 L ${ankleOutL - 16} 2250 L ${hipL + 8} 1980 L ${hipL - 12} 1870
      L ${hipL} 1680 C ${hipL - 8} 1520 ${hipL} ${topY + 130} ${waistL} ${topY} Z
    "/>
    `,
    `
    <path fill="rgba(16,20,16,0.16)" d="M 946 1540 L 1000 1545 L 956 1850 L ${ankleInL + 22} 2140 L ${ankleInL} 2528 L ${ankleInL - 30} 2528 L ${ankleInL - 8} 2120 L 928 1825 Z"/>
    <path fill="rgba(16,20,16,0.16)" d="M 1054 1540 L 1000 1545 L 1044 1850 L ${ankleInR - 22} 2140 L ${ankleInR} 2528 L ${ankleInR + 30} 2528 L ${ankleInR + 8} 2120 L 1072 1825 Z"/>
    <path fill="rgba(16,20,16,0.16)" d="M ${ankleOutL} 2466 L ${ankleInL + 6} 2466 L ${ankleInL} 2528 L ${ankleOutL + 10} 2528 Z"/>
    <path fill="rgba(16,20,16,0.16)" d="M ${ankleInR - 6} 2466 L ${ankleOutR} 2466 L ${ankleOutR - 10} 2528 L ${ankleInR} 2528 Z"/>
    <path stroke="#1A1D24" stroke-width="7" d="
      M ${waistL} ${topY} Q 1000 ${topY + 26} ${waistR} ${topY}
      C ${hipR} ${topY + 130} ${hipR + 8} 1520 ${hipR} 1680
      L ${hipR + 12} 1870 L ${hipR - 8} 1980 L ${ankleOutR + 16} 2250 L ${ankleOutR + 8} 2480 L ${ankleOutR - 10} 2528
      L ${ankleInR} 2528 L ${ankleInR - 8} 2450 L ${ankleInR - 22} 2140 L 1044 1850 L 1000 1545
      L 956 1850 L ${ankleInL + 22} 2140 L ${ankleInL + 8} 2450 L ${ankleInL} 2528
      L ${ankleOutL + 10} 2528 L ${ankleOutL - 8} 2480 L ${ankleOutL - 16} 2250 L ${hipL + 8} 1980 L ${hipL - 12} 1870
      L ${hipL} 1680 C ${hipL - 8} 1520 ${hipL} ${topY + 130} ${waistL} ${topY} Z
    "/>
    <!-- Waistband & Fly -->
    <path stroke="#1A1D24" stroke-width="5.2" d="M ${waistL - 6} ${topY + 48} Q 1000 ${topY + 72} ${waistR + 6} ${topY + 48}"/>
    <path stroke="#1A1D24" stroke-width="4.8" d="M 1000 ${topY + 22} L 1000 1545"/>
    <path stroke="#1A1D24" stroke-width="3.8" d="M 984 ${topY + 58} L 984 1485 Q 984 1515 1000 1522"/>
    <path stroke="#1A1D24" stroke-width="4.5" d="M ${waistL + 46} ${topY + 12} L ${waistL + 46} ${topY + 56} M 940 ${topY + 20} L 940 ${topY + 62} M 1060 ${topY + 20} L 1060 ${topY + 62} M ${waistR - 46} ${topY + 12} L ${waistR - 46} ${topY + 56}"/>
    <!-- Cargo Bellows Pockets -->
    <path stroke="#1A1D24" stroke-width="5" d="M ${hipL - 4} 1715 L ${hipL + 72} 1722 L ${hipL + 68} 1945 L ${hipL - 8} 1930 Z"/>
    <path stroke="#1A1D24" stroke-width="4.5" d="M ${hipL - 2} 1715 L ${hipL + 36} 1764 L ${hipL + 72} 1722"/>
    <path stroke="#1A1D24" stroke-width="5" d="M ${hipR + 4} 1715 L ${hipR - 72} 1722 L ${hipR - 68} 1945 L ${hipR + 8} 1930 Z"/>
    <path stroke="#1A1D24" stroke-width="4.5" d="M ${hipR + 2} 1715 L ${hipR - 36} 1764 L ${hipR - 72} 1722"/>
    <!-- Knee Darts & Ankle Cuffs -->
    <path stroke="#1A1D24" stroke-width="4.2" d="M ${ankleOutL - 12} 1990 Q 882 2014 942 1982 M ${ankleOutR + 12} 1990 Q 1118 2014 1058 1982"/>
    <path stroke="#1A1D24" stroke-width="4.8" d="M ${ankleOutL} 2468 L ${ankleInL + 4} 2468 M ${ankleOutR} 2468 L ${ankleInR - 4} 2468"/>
    `
  );
}

// 4. ТАКТИЧЕСКИЙ ЖИЛЕТ (Tactical Vest — Dual M/F cut)
function buildTacticalVestVariant(gender: MannequinGender): GarmentGenderVariant {
  const isF = gender === 'female';
  const shL = isF ? 856 : 828;
  const shR = 2000 - shL;
  const sideTopL = isF ? 812 : 776;
  const sideTopR = 2000 - sideTopL;
  const waistL = isF ? 842 : 798;
  const waistR = 2000 - waistL;
  const hemL = isF ? 806 : 790;
  const hemR = 2000 - hemL;
  const hemY = isF ? 1275 : 1320;

  return makeVariant(
    730,
    655,
    540,
    695,
    `
    <path fill="#FFFFFF" d="
      M ${shL} 678 L 934 670 L 950 755 L 1000 780 L 1050 755 L 1066 670 L ${shR} 678
      L ${sideTopR} 735 L ${sideTopR - 14} 915 Q ${waistR} 1090 ${hemR} ${hemY}
      L 1006 ${hemY + 18} L 994 ${hemY + 18} L ${hemL} ${hemY}
      Q ${waistL} 1090 ${sideTopL + 14} 915 L ${sideTopL} 735 Z
    "/>
    `,
    `
    <path fill="rgba(12,14,18,0.22)" d="M ${waistL + 4} 975 L 980 975 L 980 ${hemY + 8} L ${hemL + 4} ${hemY - 4} Z"/>
    <path fill="rgba(12,14,18,0.22)" d="M ${waistR - 4} 975 L 1020 975 L 1020 ${hemY + 8} L ${hemR - 4} ${hemY - 4} Z"/>
    <path stroke="#181B22" stroke-width="7" d="
      M ${shL} 678 L 934 670 L 950 755 L 1000 780 L 1050 755 L 1066 670 L ${shR} 678
      L ${sideTopR} 735 L ${sideTopR - 14} 915 Q ${waistR} 1090 ${hemR} ${hemY}
      L 1006 ${hemY + 18} L 994 ${hemY + 18} L ${hemL} ${hemY}
      Q ${waistL} 1090 ${sideTopL + 14} 915 L ${sideTopL} 735 Z
    "/>
    <path stroke="#181B22" stroke-width="6.5" d="M 1000 780 L 1000 ${hemY + 16}"/>
    <path stroke="#6D7484" stroke-width="2.8" stroke-dasharray="8 8" d="M 1000 794 L 1000 ${hemY + 6}"/>
    <rect x="${shL + 8}" y="720" width="46" height="32" rx="5" fill="#252830" stroke="#181B22" stroke-width="4"/>
    <rect x="${shR - 54}" y="720" width="46" height="32" rx="5" fill="#252830" stroke="#181B22" stroke-width="4"/>
    <rect x="${waistL + 12}" y="838" width="${968 - (waistL + 12)}" height="112" rx="8" stroke="#181B22" stroke-width="5"/>
    <rect x="1032" y="838" width="${968 - (waistL + 12)}" height="112" rx="8" stroke="#181B22" stroke-width="5"/>
    <rect x="${waistL + 4}" y="1005" width="${972 - (waistL + 4)}" height="${hemY - 1045}" rx="9" stroke="#181B22" stroke-width="5"/>
    <rect x="1028" y="1005" width="${972 - (waistL + 4)}" height="${hemY - 1045}" rx="9" stroke="#181B22" stroke-width="5"/>
    <path stroke="#181B22" stroke-width="4" d="M ${waistL + 14} 1068 L 966 1068 M ${waistL + 14} 1124 L 966 1124 M 1034 1068 L ${waistR - 14} 1068 M 1034 1124 L ${waistR - 14} 1124"/>
    `
  );
}

// 5. КОЖАНАЯ КУРТКА (Biker Leather Jacket — Dual M/F cut)
function buildBikerJacketVariant(gender: MannequinGender): GarmentGenderVariant {
  const isF = gender === 'female';
  const shL = isF ? 774 : 720;
  const shR = 2000 - shL;
  const slOutL = isF ? 634 : 574;
  const slOutR = 2000 - slOutL;
  const slInL = isF ? 720 : 668;
  const slInR = 2000 - slInL;
  const armpitL = isF ? 816 : 782;
  const armpitR = 2000 - armpitL;
  const waistL = isF ? 844 : 796;
  const waistR = 2000 - waistL;
  const hemL = isF ? 808 : 786;
  const hemR = 2000 - hemL;
  const hemY = isF ? 1275 : 1345;
  const cuffY = isF ? 1404 : 1422;

  return makeVariant(
    535,
    645,
    930,
    805,
    `
    <path fill="#FFFFFF" d="
      M 928 664 L ${shL} 708 C ${shL - 48} 728 ${slOutL + 42} 802 ${slOutL + 22} 942 L ${slOutL + 6} 1205 L ${slOutL} ${cuffY}
      L ${slInL} ${cuffY + 12} L ${slInL + 28} 1188 L ${armpitL} 934
      Q ${waistL} 1085 ${hemL} ${hemY} L ${hemR} ${hemY}
      Q ${waistR} 1085 ${armpitR} 934 L ${slInR - 28} 1188 L ${slInR} ${cuffY + 12} L ${slOutR} ${cuffY}
      L ${slOutR - 6} 1205 L ${slOutR - 22} 942 C ${slOutR - 42} 802 ${shR + 48} 728 ${shR} 708 L 1072 664
      L 1000 756 Z
    "/>
    `,
    `
    <path fill="rgba(255,255,255,0.16)" d="M ${shL + 16} 730 L 868 704 L 838 820 L ${shL + 10} 852 Z"/>
    <path fill="rgba(255,255,255,0.16)" d="M ${shR - 16} 730 L 1132 704 L 1162 820 L ${shR - 10} 852 Z"/>
    <path fill="rgba(10,12,16,0.24)" d="M ${hemL} ${hemY - 58} L ${hemR} ${hemY - 58} L ${hemR} ${hemY} L ${hemL} ${hemY} Z"/>
    <path stroke="#14161C" stroke-width="7" d="
      M 928 664 L ${shL} 708 C ${shL - 48} 728 ${slOutL + 42} 802 ${slOutL + 22} 942 L ${slOutL + 6} 1205 L ${slOutL} ${cuffY}
      L ${slInL} ${cuffY + 12} L ${slInL + 28} 1188 L ${armpitL} 934
      Q ${waistL} 1085 ${hemL} ${hemY} L ${hemR} ${hemY}
      Q ${waistR} 1085 ${armpitR} 934 L ${slInR - 28} 1188 L ${slInR} ${cuffY + 12} L ${slOutR} ${cuffY}
      L ${slOutR - 6} 1205 L ${slOutR - 22} 942 C ${slOutR - 42} 802 ${shR + 48} 728 ${shR} 708 L 1072 664
      L 1000 756 Z
    "/>
    <path stroke="#14161C" stroke-width="5.5" d="M 928 664 L 848 774 L 922 828 L 992 912"/>
    <path stroke="#14161C" stroke-width="5.5" d="M 1072 664 L 1162 778 L 1080 844 L 996 916 L 966 ${hemY}"/>
    <path stroke="#C7CDD8" stroke-width="4.5" d="M 1076 840 L 966 ${hemY - 8}"/>
    <path stroke="#C7CDD8" stroke-width="4" d="M ${armpitL + 28} 920 L 924 948 M ${waistR - 20} 1035 L 1094 1142 M ${waistL + 20} 1068 L 896 1165"/>
    <path stroke="#14161C" stroke-width="5" d="M ${hemL} ${hemY - 56} L ${hemR} ${hemY - 56}"/>
    <rect x="974" y="${hemY - 58}" width="52" height="52" rx="6" stroke="#D5DBE6" stroke-width="4.5"/>
    `
  );
}

// 6. ВЫСОКИЕ КЕДЫ (High-Top Sneakers — Dual M/F aligned to anatomical feet y=2660)
function buildSneakersVariant(gender: MannequinGender): GarmentGenderVariant {
  const isF = gender === 'female';
  const lOut = isF ? 810 : 768;
  const lIn = isF ? 944 : 932;
  const rOut = 2000 - lOut;
  const rIn = 2000 - lIn;
  const ankL = isF ? 856 : 832;
  const ankR = 2000 - ankL;

  return makeVariant(
    740,
    2435,
    520,
    255,
    `
    <path fill="#FFFFFF" d="
      M ${ankL} 2462 L ${lIn - 6} 2462 L ${lIn} 2582 C ${lIn + 4} 2628 ${lIn - 6} 2664 ${lIn - 36} 2672
      L ${lOut + 18} 2674 C ${lOut - 4} 2668 ${lOut - 6} 2634 ${lOut + 12} 2598 L ${ankL - 8} 2528 Z
    "/>
    <path fill="#FFFFFF" d="
      M ${ankR} 2462 L ${rIn + 6} 2462 L ${rIn} 2582 C ${rIn - 4} 2628 ${rIn + 6} 2664 ${rIn + 36} 2672
      L ${rOut - 18} 2674 C ${rOut + 4} 2668 ${rOut + 6} 2634 ${rOut - 12} 2598 L ${ankR + 8} 2528 Z
    "/>
    `,
    `
    <path fill="#EAE6DC" stroke="#1A1D24" stroke-width="6" d="
      M ${lOut + 4} 2634 C ${(lOut + lIn) / 2} 2652 ${lIn - 16} 2650 ${lIn} 2630 L ${lIn - 4} 2668
      C ${lIn - 42} 2682 ${lOut + 36} 2684 ${lOut + 4} 2664 Z
    "/>
    <path fill="#EAE6DC" stroke="#1A1D24" stroke-width="6" d="
      M ${rOut - 4} 2634 C ${(rOut + rIn) / 2} 2652 ${rIn + 16} 2650 ${rIn} 2630 L ${rIn + 4} 2668
      C ${rIn + 42} 2682 ${rOut - 36} 2684 ${rOut - 4} 2664 Z
    "/>
    <path stroke="#1A1D24" stroke-width="6.5" d="
      M ${ankL} 2462 L ${lIn - 6} 2462 L ${lIn} 2582 C ${lIn + 4} 2628 ${lIn - 6} 2664 ${lIn - 36} 2672
      L ${lOut + 18} 2674 C ${lOut - 4} 2668 ${lOut - 6} 2634 ${lOut + 12} 2598 L ${ankL - 8} 2528 Z
    "/>
    <path stroke="#1A1D24" stroke-width="6.5" d="
      M ${ankR} 2462 L ${rIn + 6} 2462 L ${rIn} 2582 C ${rIn - 4} 2628 ${rIn + 6} 2664 ${rIn + 36} 2672
      L ${rOut - 18} 2674 C ${rOut + 4} 2668 ${rOut + 6} 2634 ${rOut - 12} 2598 L ${ankR + 8} 2528 Z
    "/>
    <path stroke="#F4F2EC" stroke-width="6" d="
      M ${ankL + 8} 2514 L ${lIn - 24} 2528 M ${lIn - 24} 2514 L ${ankL + 8} 2528
      M ${ankL} 2550 L ${lIn - 28} 2566 M ${lIn - 28} 2550 L ${ankL} 2566
      M ${ankR - 8} 2514 L ${rIn + 24} 2528 M ${rIn + 24} 2514 L ${ankR - 8} 2528
      M ${ankR} 2550 L ${rIn + 28} 2566 M ${rIn + 28} 2550 L ${ankR} 2566
    "/>
    <path stroke="#1A1D24" stroke-width="2.2" d="
      M ${ankL + 8} 2514 L ${lIn - 24} 2528 M ${lIn - 24} 2514 L ${ankL + 8} 2528
      M ${ankL} 2550 L ${lIn - 28} 2566 M ${lIn - 28} 2550 L ${ankL} 2566
      M ${ankR - 8} 2514 L ${rIn + 24} 2528 M ${rIn + 24} 2514 L ${ankR - 8} 2528
      M ${ankR} 2550 L ${rIn + 28} 2566 M ${rIn + 28} 2550 L ${ankR} 2566
    "/>
    `
  );
}

// 7. ТАКТИЧЕСКИЕ БОТИНКИ (Tactical Combat Boots — Dual M/F)
function buildTacticalBootsVariant(gender: MannequinGender): GarmentGenderVariant {
  const isF = gender === 'female';
  const lOut = isF ? 806 : 762;
  const lIn = isF ? 948 : 936;
  const rOut = 2000 - lOut;
  const rIn = 2000 - lIn;
  const ankL = isF ? 850 : 826;
  const ankR = 2000 - ankL;

  return makeVariant(
    735,
    2365,
    530,
    325,
    `
    <path fill="#FFFFFF" d="
      M ${ankL} 2388 L ${lIn - 4} 2388 L ${lIn + 2} 2580 C ${lIn + 6} 2630 ${lIn - 6} 2668 ${lIn - 38} 2676
      L ${lOut + 14} 2678 C ${lOut - 8} 2668 ${lOut - 8} 2630 ${lOut + 12} 2592 L ${ankL - 8} 2500 Z
    "/>
    <path fill="#FFFFFF" d="
      M ${ankR} 2388 L ${rIn + 4} 2388 L ${rIn - 2} 2580 C ${rIn - 6} 2630 ${rIn + 6} 2668 ${rIn + 38} 2676
      L ${rOut - 14} 2678 C ${rOut + 8} 2668 ${rOut + 8} 2630 ${rOut - 12} 2592 L ${ankR + 8} 2500 Z
    "/>
    `,
    `
    <path fill="#22252C" stroke="#14161B" stroke-width="6.5" d="
      M ${lOut} 2628 Q ${(lOut + lIn) / 2} 2652 ${lIn + 2} 2624 L ${lIn - 4} 2676 L ${lOut + 4} 2676 Z
    "/>
    <path fill="#22252C" stroke="#14161B" stroke-width="6.5" d="
      M ${rOut} 2628 Q ${(rOut + rIn) / 2} 2652 ${rIn - 2} 2624 L ${rIn + 4} 2676 L ${rOut - 4} 2676 Z
    "/>
    <path stroke="#14161B" stroke-width="6.8" d="
      M ${ankL} 2388 L ${lIn - 4} 2388 L ${lIn + 2} 2580 C ${lIn + 6} 2630 ${lIn - 6} 2668 ${lIn - 38} 2676
      L ${lOut + 14} 2678 C ${lOut - 8} 2668 ${lOut - 8} 2630 ${lOut + 12} 2592 L ${ankL - 8} 2500 Z
    "/>
    <path stroke="#14161B" stroke-width="6.8" d="
      M ${ankR} 2388 L ${rIn + 4} 2388 L ${rIn - 2} 2580 C ${rIn - 6} 2630 ${rIn + 6} 2668 ${rIn + 38} 2676
      L ${rOut - 14} 2678 C ${rOut + 8} 2668 ${rOut + 8} 2630 ${rOut - 12} 2592 L ${ankR + 8} 2500 Z
    "/>
    <path stroke="#14161B" stroke-width="5" d="
      M ${ankL + 14} 2436 L ${lIn - 18} 2436 M ${ankL + 10} 2472 L ${lIn - 18} 2472 M ${ankL + 6} 2510 L ${lIn - 20} 2510 M ${ankL} 2548 L ${lIn - 24} 2548
      M ${ankR - 14} 2436 L ${rIn + 18} 2436 M ${ankR - 10} 2472 L ${rIn + 18} 2472 M ${ankR - 6} 2510 L ${rIn + 20} 2510 M ${ankR} 2548 L ${rIn + 24} 2548
    "/>
    `
  );
}

// 8. ШАПКА-БИНИ (Beanie Hat — Dual M/F fitted to cranial dimensions)
function buildBeanieVariant(gender: MannequinGender): GarmentGenderVariant {
  const isF = gender === 'female';
  const l = isF ? 896 : 888;
  const r = 2000 - l;
  const topY = isF ? 236 : 230;

  return makeVariant(
    865,
    210,
    270,
    185,
    `
    <path fill="#FFFFFF" d="
      M ${l} 366 C ${l - 2} 290 ${l + 42} ${topY} 1000 ${topY}
      C ${r - 42} ${topY} ${r + 2} 290 ${r} 366
      C ${r + 6} 376 ${r + 2} 388 ${r - 12} 388
      Q 1000 370 ${l + 12} 388
      C ${l - 2} 388 ${l - 6} 376 ${l} 366 Z
    "/>
    `,
    `
    <path fill="rgba(16,22,32,0.18)" d="M ${l} 324 Q 1000 306 ${r} 324 L ${r} 376 Q 1000 362 ${l} 376 Z"/>
    <path stroke="#1A1D24" stroke-width="6.5" d="
      M ${l} 366 C ${l - 2} 290 ${l + 42} ${topY} 1000 ${topY}
      C ${r - 42} ${topY} ${r + 2} 290 ${r} 366
      C ${r + 6} 376 ${r + 2} 388 ${r - 12} 388
      Q 1000 370 ${l + 12} 388
      C ${l - 2} 388 ${l - 6} 376 ${l} 366 Z
    "/>
    <path stroke="#1A1D24" stroke-width="5" d="M ${l - 1} 326 Q 1000 308 ${r + 1} 326"/>
    <path stroke="#1A1D24" stroke-width="3" d="
      M 930 258 C 920 282 916 306 916 324 M 964 240 C 958 270 956 298 956 318
      M 1000 ${topY} L 1000 315
      M 1036 240 C 1042 270 1044 298 1044 318 M 1070 258 C 1080 282 1084 306 1084 324
    "/>
    <path stroke="#1A1D24" stroke-width="2.8" d="
      M 920 328 L 918 380 M 948 324 L 948 376 M 974 320 L 974 373 M 1000 318 L 1000 372
      M 1026 320 L 1026 373 M 1052 324 L 1052 376 M 1080 328 L 1082 380
    "/>
    `
  );
}

// 9. РЮКЗАК (Techwear Backpack Straps — Dual M/F)
function buildBackpackVariant(gender: MannequinGender): GarmentGenderVariant {
  const isF = gender === 'female';
  const outL = isF ? 824 : 792;
  const inL = isF ? 878 : 856;
  const outR = 2000 - outL;
  const inR = 2000 - inL;

  return makeVariant(
    740,
    635,
    520,
    555,
    `
    <path fill="#FFFFFF" d="
      M ${outL} 690 C ${outL + 6} 656 ${inL - 22} 650 ${inL} 666 L ${inL + 8} 740 L ${inL - 10} 900 L ${inL - 36} 1125 L ${outL - 8} 1116 L ${outL - 6} 880 Z
    "/>
    <path fill="#FFFFFF" d="
      M ${outR} 690 C ${outR - 6} 656 ${inR + 22} 650 ${inR} 666 L ${inR - 8} 740 L ${inR + 10} 900 L ${inR + 36} 1125 L ${outR + 8} 1116 L ${outR + 6} 880 Z
    "/>
    `,
    `
    <path fill="rgba(12,14,18,0.28)" d="M ${outL} 690 C ${outL + 6} 656 ${inL - 22} 650 ${inL} 666 L ${inL + 8} 740 L ${inL - 10} 900 L ${inL - 36} 1125 L ${outL - 8} 1116 L ${outL - 6} 880 Z"/>
    <path fill="rgba(12,14,18,0.28)" d="M ${outR} 690 C ${outR - 6} 656 ${inR + 22} 650 ${inR} 666 L ${inR - 8} 740 L ${inR + 10} 900 L ${inR + 36} 1125 L ${outR + 8} 1116 L ${outR + 6} 880 Z"/>
    <path stroke="#14161B" stroke-width="6.5" d="M ${outL} 690 C ${outL + 6} 656 ${inL - 22} 650 ${inL} 666 L ${inL + 8} 740 L ${inL - 10} 900 L ${inL - 36} 1125 L ${outL - 8} 1116 L ${outL - 6} 880 Z"/>
    <path stroke="#14161B" stroke-width="6.5" d="M ${outR} 690 C ${outR - 6} 656 ${inR + 22} 650 ${inR} 666 L ${inR - 8} 740 L ${inR + 10} 900 L ${inR + 36} 1125 L ${outR + 8} 1116 L ${outR + 6} 880 Z"/>
    <rect x="${outL + 4}" y="936" width="34" height="24" rx="5" fill="#2B303A" stroke="#14161B" stroke-width="4"/>
    <rect x="${outR - 38}" y="936" width="34" height="24" rx="5" fill="#2B303A" stroke="#14161B" stroke-width="4"/>
    `
  );
}

// 10. НАПЛЕЧНИКИ (Armor Pauldrons — Dual M/F)
function buildPauldronsVariant(gender: MannequinGender): GarmentGenderVariant {
  const isF = gender === 'female';
  const shift = isF ? 48 : 0;
  return makeVariant(
    595,
    645,
    810,
    350,
    `
    <path fill="#FFFFFF" d="
      M ${848 + shift * 0.4} 676 C ${768 + shift} 676 ${682 + shift} 708 ${638 + shift} 782 L ${620 + shift} 882 L ${668 + shift} 944 L ${762 + shift} 914 L ${824 + shift * 0.6} 796 Z
    "/>
    <path fill="#FFFFFF" d="
      M ${1152 - shift * 0.4} 676 C ${1232 - shift} 676 ${1318 - shift} 708 ${1362 - shift} 782 L ${1380 - shift} 882 L ${1332 - shift} 944 L ${1238 - shift} 914 L ${1176 - shift * 0.6} 796 Z
    "/>
    `,
    `
    <path fill="rgba(255,255,255,0.28)" d="M ${826 + shift * 0.4} 690 C ${764 + shift} 696 ${704 + shift} 724 ${666 + shift} 782 L ${730 + shift} 792 C ${758 + shift} 748 ${798 + shift * 0.7} 724 ${838 + shift * 0.4} 712 Z"/>
    <path fill="rgba(255,255,255,0.28)" d="M ${1174 - shift * 0.4} 690 C ${1236 - shift} 696 ${1296 - shift} 724 ${1334 - shift} 782 L ${1270 - shift} 792 C ${1242 - shift} 748 ${1202 - shift * 0.7} 724 ${1162 - shift * 0.4} 712 Z"/>
    <path fill="rgba(16,20,28,0.22)" d="M ${628 + shift} 848 L ${772 + shift} 826 L ${762 + shift} 914 L ${668 + shift} 944 L ${620 + shift} 882 Z"/>
    <path fill="rgba(16,20,28,0.22)" d="M ${1372 - shift} 848 L ${1228 - shift} 826 L ${1238 - shift} 914 L ${1332 - shift} 944 L ${1380 - shift} 882 Z"/>
    <path stroke="#1A1D24" stroke-width="7" d="M ${848 + shift * 0.4} 676 C ${768 + shift} 676 ${682 + shift} 708 ${638 + shift} 782 L ${620 + shift} 882 L ${668 + shift} 944 L ${762 + shift} 914 L ${824 + shift * 0.6} 796 Z"/>
    <path stroke="#1A1D24" stroke-width="7" d="M ${1152 - shift * 0.4} 676 C ${1232 - shift} 676 ${1318 - shift} 708 ${1362 - shift} 782 L ${1380 - shift} 882 L ${1332 - shift} 944 L ${1238 - shift} 914 L ${1176 - shift * 0.6} 796 Z"/>
    <path stroke="#1A1D24" stroke-width="5.2" d="M ${636 + shift} 814 Q ${722 + shift} 790 ${792 + shift} 820 M ${1364 - shift} 814 Q ${1278 - shift} 790 ${1208 - shift} 820"/>
    <path stroke="#1A1D24" stroke-width="5.5" d="M ${844 + shift * 0.4} 728 Q 1000 774 ${1156 - shift * 0.4} 728"/>
    `
  );
}

// 11. ШАРФ-СНУД (Neck Gaiter / Scarf — Dual M/F)
function buildNeckScarfVariant(gender: MannequinGender): GarmentGenderVariant {
  const isF = gender === 'female';
  const topL = isF ? 934 : 922;
  const botL = isF ? 896 : 882;
  return makeVariant(
    860,
    555,
    280,
    210,
    `
    <path fill="#FFFFFF" d="
      M ${topL} 574 Q 1000 598 ${2000 - topL} 574 L ${2000 - botL} 686
      C ${2000 - botL + 8} 722 1066 750 1000 752
      C 934 750 ${botL - 8} 722 ${botL} 686 Z
    "/>
    `,
    `
    <path fill="rgba(16,20,26,0.18)" d="M ${botL + 6} 664 Q 1000 704 ${2000 - botL - 6} 664 L ${2000 - botL} 698 Q 1000 748 ${botL} 698 Z"/>
    <path stroke="#1A1D24" stroke-width="6.5" d="
      M ${topL} 574 Q 1000 598 ${2000 - topL} 574 L ${2000 - botL} 686
      C ${2000 - botL + 8} 722 1066 750 1000 752
      C 934 750 ${botL - 8} 722 ${botL} 686 Z
    "/>
    <path stroke="#1A1D24" stroke-width="4.2" d="M ${topL - 12} 624 Q 1000 666 ${2000 - topL + 12} 624 M ${botL + 10} 670 Q 1000 716 ${2000 - botL - 10} 670"/>
    `
  );
}

// 12. ПЕРЧАТКИ БЕЗ ПАЛЬЦЕВ (Fingerless Gloves — Dual M/F aligned to hands)
function buildGlovesVariant(gender: MannequinGender): GarmentGenderVariant {
  const isF = gender === 'female';
  const lx = isF ? 634 : 574;
  const lw = isF ? 82 : 98;
  const rx = 2000 - lx - lw;

  return makeVariant(
    555,
    1410,
    890,
    190,
    `
    <path fill="#FFFFFF" d="
      M ${lx + 10} 1435 L ${lx + lw} 1442 L ${lx + lw + 4} 1532 L ${lx + lw - 12} 1560 L ${lx + lw - 24} 1550 L ${lx + lw - 28} 1572 L ${lx} 1566 L ${lx - 2} 1510 Z
    "/>
    <path fill="#FFFFFF" d="
      M ${rx + lw - 10} 1435 L ${rx} 1442 L ${rx - 4} 1532 L ${rx + 12} 1560 L ${rx + 24} 1550 L ${rx + 28} 1572 L ${rx + lw} 1566 L ${rx + lw + 2} 1510 Z
    "/>
    `,
    `
    <path stroke="#181B22" stroke-width="6.5" d="
      M ${lx + 10} 1435 L ${lx + lw} 1442 L ${lx + lw + 4} 1532 L ${lx + lw - 12} 1560 L ${lx + lw - 24} 1550 L ${lx + lw - 28} 1572 L ${lx} 1566 L ${lx - 2} 1510 Z
    "/>
    <path stroke="#181B22" stroke-width="6.5" d="
      M ${rx + lw - 10} 1435 L ${rx} 1442 L ${rx - 4} 1532 L ${rx + 12} 1560 L ${rx + 24} 1550 L ${rx + 28} 1572 L ${rx + lw} 1566 L ${rx + lw + 2} 1510 Z
    "/>
    <path stroke="#181B22" stroke-width="4.5" d="M ${lx + 6} 1468 L ${lx + lw} 1474 M ${lx + 2} 1524 L ${lx + lw - 22} 1530"/>
    <path stroke="#181B22" stroke-width="4.5" d="M ${rx + lw - 6} 1468 L ${rx} 1474 M ${rx + lw - 2} 1524 L ${rx + 22} 1530"/>
    `
  );
}

// ============================================================================
// GENDER-SPECIFIC STARTER ITEMS (Demonstrate single-gender filtering clearly)
// ============================================================================

// 13. КОРСЕТ-ЖИЛЕТ (Female-only tailored fantasy/streetwear corset bodice — Женщина)
const femaleCorsetVariant = makeVariant(
  805,
  780,
  390,
  455,
  `
  <path fill="#FFFFFF" d="
    M 840 845 C 880 810 950 822 1000 872 C 1050 822 1120 810 1160 845
    C 1168 915 1152 1005 1138 1084
    C 1156 1135 1172 1178 1176 1212
    Q 1088 1188 1000 1222 Q 912 1188 824 1212
    C 828 1178 844 1135 862 1084
    C 848 1005 832 915 840 845 Z
  "/>
  `,
  `
  <path fill="rgba(16,18,26,0.18)" d="M 858 1068 Q 1000 1104 1142 1068 L 1176 1212 Q 1000 1190 824 1212 Z"/>
  <path stroke="#1A1D24" stroke-width="6.8" d="
    M 840 845 C 880 810 950 822 1000 872 C 1050 822 1120 810 1160 845
    C 1168 915 1152 1005 1138 1084
    C 1156 1135 1172 1178 1176 1212
    Q 1088 1188 1000 1222 Q 912 1188 824 1212
    C 828 1178 844 1135 862 1084
    C 848 1005 832 915 840 845 Z
  "/>
  <!-- Boning Channels & Center Lacing -->
  <path stroke="#1A1D24" stroke-width="4.2" d="
    M 918 836 Q 928 1015 908 1200 M 1082 836 Q 1072 1015 1092 1200
    M 966 866 L 966 1212 M 1034 866 L 1034 1212
  "/>
  <path stroke="#1A1D24" stroke-width="4" d="
    M 970 912 L 1030 946 M 1030 912 L 970 946
    M 970 974 L 1030 1008 M 1030 974 L 970 1008
    M 970 1038 L 1030 1072 M 1030 1038 L 970 1072
    M 970 1102 L 1030 1136 M 1030 1102 L 970 1136
  "/>
  `
);

// 14. ПЛИССИРОВАННАЯ ЮБКА (Female-only pleated skirt — Женщина)
const femalePleatedSkirtVariant = makeVariant(
  725,
  1125,
  550,
  620,
  `
  <path fill="#FFFFFF" d="
    M 852 1142 Q 1000 1168 1148 1142
    L 1168 1222 C 1208 1385 1236 1545 1254 1702
    Q 1130 1732 1000 1726 Q 870 1732 746 1702
    C 764 1545 792 1385 832 1222 Z
  "/>
  `,
  `
  <path fill="rgba(16,18,26,0.16)" d="M 852 1142 Q 1000 1168 1148 1142 L 1162 1206 Q 1000 1230 838 1206 Z"/>
  <path fill="rgba(16,18,26,0.12)" d="M 838 1210 L 892 1218 L 856 1716 L 788 1708 Z M 968 1224 L 1032 1224 L 1038 1726 L 962 1726 Z M 1108 1218 L 1162 1210 L 1212 1708 L 1144 1716 Z"/>
  <path stroke="#1A1D24" stroke-width="6.8" d="
    M 852 1142 Q 1000 1168 1148 1142
    L 1168 1222 C 1208 1385 1236 1545 1254 1702
    Q 1130 1732 1000 1726 Q 870 1732 746 1702
    C 764 1545 792 1385 832 1222 Z
  "/>
  <path stroke="#1A1D24" stroke-width="5" d="M 838 1206 Q 1000 1230 1162 1206"/>
  <!-- Crisp Pleat Lines -->
  <path stroke="#1A1D24" stroke-width="4.2" d="
    M 888 1218 L 832 1712 M 942 1224 L 916 1722 M 1000 1226 L 1000 1726
    M 1058 1224 L 1084 1722 M 1112 1218 L 1168 1712
  "/>
  `
);

// 15. ТЯЖЁЛЫЙ НАГРУДНИК (Male-only heavy knight cuirass — Мужчина)
const maleCuirassVariant = makeVariant(
  745,
  660,
  510,
  655,
  `
  <path fill="#FFFFFF" d="
    M 838 684 L 932 674 Q 1000 726 1068 674 L 1162 684
    L 1230 742 L 1200 946 L 1170 1152 L 1196 1265
    Q 1098 1300 1000 1304 Q 902 1300 804 1265
    L 830 1152 L 800 946 L 770 742 Z
  "/>
  `,
  `
  <path fill="rgba(255,255,255,0.26)" d="M 818 764 L 986 774 L 986 936 L 834 912 Z"/>
  <path fill="rgba(14,18,26,0.22)" d="M 1000 760 L 1198 756 L 1170 1152 L 1000 1168 Z"/>
  <path stroke="#1A1D24" stroke-width="7" d="
    M 838 684 L 932 674 Q 1000 726 1068 674 L 1162 684
    L 1230 742 L 1200 946 L 1170 1152 L 1196 1265
    Q 1098 1300 1000 1304 Q 902 1300 804 1265
    L 830 1152 L 800 946 L 770 742 Z
  "/>
  <!-- Center Ridge, Pectoral Bevels & Faulds -->
  <path stroke="#1A1D24" stroke-width="5.5" d="M 1000 726 L 1000 1302"/>
  <path stroke="#1A1D24" stroke-width="4.8" d="M 816 932 Q 912 968 1000 946 Q 1088 968 1184 932"/>
  <path stroke="#1A1D24" stroke-width="5" d="M 830 1148 Q 1000 1186 1170 1148 M 816 1208 Q 1000 1244 1184 1208"/>
  <circle cx="854" cy="726" r="6" fill="#C9D0DC" stroke="#1A1D24" stroke-width="2.5"/>
  <circle cx="1146" cy="726" r="6" fill="#C9D0DC" stroke="#1A1D24" stroke-width="2.5"/>
  `
);

// Build dual variants once
const denimM = buildDenimJacketVariant('male');
const denimF = buildDenimJacketVariant('female');
const hoodieM = buildHoodieVariant('male');
const hoodieF = buildHoodieVariant('female');
const cargoM = buildCargoPantsVariant('male');
const cargoF = buildCargoPantsVariant('female');
const vestM = buildTacticalVestVariant('male');
const vestF = buildTacticalVestVariant('female');
const bikerM = buildBikerJacketVariant('male');
const bikerF = buildBikerJacketVariant('female');
const sneakersM = buildSneakersVariant('male');
const sneakersF = buildSneakersVariant('female');
const bootsM = buildTacticalBootsVariant('male');
const bootsF = buildTacticalBootsVariant('female');
const beanieM = buildBeanieVariant('male');
const beanieF = buildBeanieVariant('female');
const backpackM = buildBackpackVariant('male');
const backpackF = buildBackpackVariant('female');
const pauldronsM = buildPauldronsVariant('male');
const pauldronsF = buildPauldronsVariant('female');
const scarfM = buildNeckScarfVariant('male');
const scarfF = buildNeckScarfVariant('female');
const glovesM = buildGlovesVariant('male');
const glovesF = buildGlovesVariant('female');

// ============================================================================
// REAL GENERATED STUDIO FABRIC / CONSTRUCTION REFERENCES
// ============================================================================
const REF_DENIM = './src/assets/images/ref_denim_folds_1797006569654.jpg';
const REF_COTTON = './src/assets/images/ref_cotton_hoodie_1797006568974.jpg';
const REF_RIPSTOP = './src/assets/images/ref_ripstop_cargo_1797006917861.jpg';
const REF_SNEAKER = './src/assets/images/ref_sneaker_leather_1797006921123.jpg';
const REF_BEANIE = './src/assets/images/ref_ribbed_beanie_1797006920845.jpg';
const REF_CORDURA = './src/assets/images/ref_cordura_pack_1797006929123.jpg';

export const STARTER_PACK: CltmPack = {
  id: 'starter_core_v1',
  name: 'Core Studio Pack v1.0',
  author: 'Clothmaker Team',
  version: '1.0.4',
  description: 'Базовый набор адаптивной мужской и женской одежды для 8-головых манекенов Base_Male_v1 и Base_Female_v1.',
  itemCount: 15,
  isBuiltIn: true,
};

export const STARTER_WARDROBE: WardrobeItem[] = [
  {
    id: 'oversized_denim_jacket',
    name: 'Оверсайз джинсовка',
    slot: 'torso',
    tags: ['Мужчина', 'Женщина', 'Стритвир', 'Оверсайз'],
    packId: STARTER_PACK.id,
    ...denimM,
    defaultColor: '#5B7C99',
    genderVariants: { male: denimM, female: denimF },
    references: [
      {
        id: 'ref_denim_01',
        title: 'Оверсайз джинсовка',
        caption: 'Складки денима, швы и латунная фурнитура',
        material: 'Деним 14oz',
        imageSrc: REF_DENIM,
        itemId: 'oversized_denim_jacket',
      },
    ],
  },
  {
    id: 'urban_hoodie',
    name: 'Худи с капюшоном',
    slot: 'torso',
    tags: ['Мужчина', 'Женщина', 'Стритвир', 'Оверсайз'],
    packId: STARTER_PACK.id,
    ...hoodieM,
    defaultColor: '#C98A4B',
    genderVariants: { male: hoodieM, female: hoodieF },
    references: [
      {
        id: 'ref_hoodie_01',
        title: 'Худи с капюшоном',
        caption: 'Драпировка капюшона и двойная отстрочка',
        material: 'Плотный хлопок 460 г/м²',
        imageSrc: REF_COTTON,
        itemId: 'urban_hoodie',
      },
    ],
  },
  {
    id: 'cargo_pants',
    name: 'Карго брюки',
    slot: 'legs',
    tags: ['Мужчина', 'Женщина', 'Стритвир', 'Оверсайз'],
    packId: STARTER_PACK.id,
    ...cargoM,
    defaultColor: '#666E4C',
    genderVariants: { male: cargoM, female: cargoF },
    references: [
      {
        id: 'ref_cargo_01',
        title: 'Карго брюки',
        caption: 'Объёмный карман-гармошка и клапан на кнопке',
        material: 'Рипстоп',
        imageSrc: REF_RIPSTOP,
        itemId: 'cargo_pants',
      },
    ],
  },
  {
    id: 'tactical_vest',
    name: 'Тактический жилет',
    slot: 'torso',
    tags: ['Мужчина', 'Женщина', 'Стритвир', 'Броня'],
    packId: STARTER_PACK.id,
    ...vestM,
    defaultColor: '#3E434D',
    genderVariants: { male: vestM, female: vestF },
    references: [
      {
        id: 'ref_vest_01',
        title: 'Тактический жилет',
        caption: 'Стропы MOLLE, фурнитура и усиленные швы',
        material: 'Кордура 1000D',
        imageSrc: REF_CORDURA,
        itemId: 'tactical_vest',
      },
    ],
  },
  {
    id: 'leather_biker_jacket',
    name: 'Кожаная куртка',
    slot: 'torso',
    tags: ['Мужчина', 'Женщина', 'Стритвир'],
    packId: STARTER_PACK.id,
    ...bikerM,
    defaultColor: '#2E313A',
    genderVariants: { male: bikerM, female: bikerF },
    references: [
      {
        id: 'ref_biker_01',
        title: 'Кожаная куртка',
        caption: 'Фурнитура и строчка плотной кожи',
        material: 'Натуральная кожа 1.4мм',
        imageSrc: REF_SNEAKER,
        itemId: 'leather_biker_jacket',
      },
    ],
  },
  {
    id: 'high_top_sneakers',
    name: 'Высокие кеды',
    slot: 'feet',
    tags: ['Мужчина', 'Женщина', 'Стритвир'],
    packId: STARTER_PACK.id,
    ...sneakersM,
    defaultColor: '#485970',
    genderVariants: { male: sneakersM, female: sneakersF },
    references: [
      {
        id: 'ref_sneaker_01',
        title: 'Высокие кеды',
        caption: 'Шнуровка, люверсы и вулканизированная подошва',
        material: 'Кожа + канвас',
        imageSrc: REF_SNEAKER,
        itemId: 'high_top_sneakers',
      },
    ],
  },
  {
    id: 'tactical_boots',
    name: 'Тактические ботинки',
    slot: 'feet',
    tags: ['Мужчина', 'Женщина', 'Броня', 'Стритвир'],
    packId: STARTER_PACK.id,
    ...bootsM,
    defaultColor: '#5D5B47',
    genderVariants: { male: bootsM, female: bootsF },
    references: [
      {
        id: 'ref_boots_01',
        title: 'Тактические ботинки',
        caption: 'Усиленный носок и плотная ткань верха',
        material: 'Нубук + рипстоп',
        imageSrc: REF_RIPSTOP,
        itemId: 'tactical_boots',
      },
    ],
  },
  {
    id: 'beanie_hat',
    name: 'Шапка-бини',
    slot: 'head',
    tags: ['Мужчина', 'Женщина', 'Стритвир', 'Аксессуары'],
    packId: STARTER_PACK.id,
    ...beanieM,
    defaultColor: '#5A7690',
    genderVariants: { male: beanieM, female: beanieF },
    references: [
      {
        id: 'ref_beanie_01',
        title: 'Шапка-бини',
        caption: 'Крупная вязка резинкой и отворот',
        material: 'Шерстяной трикотаж',
        imageSrc: REF_BEANIE,
        itemId: 'beanie_hat',
      },
    ],
  },
  {
    id: 'techwear_backpack',
    name: 'Рюкзак',
    slot: 'back',
    tags: ['Мужчина', 'Женщина', 'Стритвир', 'Аксессуары'],
    packId: STARTER_PACK.id,
    ...backpackM,
    defaultColor: '#363A44',
    genderVariants: { male: backpackM, female: backpackF },
    references: [
      {
        id: 'ref_pack_01',
        title: 'Рюкзак',
        caption: 'Пряжка Cobra, стропы и баллистический нейлон',
        material: 'Кордура 1000D',
        imageSrc: REF_CORDURA,
        itemId: 'techwear_backpack',
      },
    ],
  },
  {
    id: 'armor_pauldrons',
    name: 'Наплечники',
    slot: 'arms',
    tags: ['Мужчина', 'Женщина', 'Фэнтези', 'Броня'],
    packId: STARTER_PACK.id,
    ...pauldronsM,
    defaultColor: '#6F7788',
    genderVariants: { male: pauldronsM, female: pauldronsF },
    references: [
      {
        id: 'ref_pauldron_01',
        title: 'Наплечники',
        caption: 'Фурнитура крепления и фактура строп',
        material: 'Матовая сталь + кожа',
        imageSrc: REF_CORDURA,
        itemId: 'armor_pauldrons',
      },
    ],
  },
  {
    id: 'tactical_scarf',
    name: 'Шарф-снуд',
    slot: 'neck',
    tags: ['Мужчина', 'Женщина', 'Фэнтези', 'Аксессуары'],
    packId: STARTER_PACK.id,
    ...scarfM,
    defaultColor: '#4A5464',
    genderVariants: { male: scarfM, female: scarfF },
    references: [
      {
        id: 'ref_scarf_01',
        title: 'Шарф-снуд',
        caption: 'Складки плотной вязки у ворота',
        material: 'Шерсть мериноса',
        imageSrc: REF_BEANIE,
        itemId: 'tactical_scarf',
      },
    ],
  },
  {
    id: 'fingerless_gloves',
    name: 'Перчатки без пальцев',
    slot: 'hands',
    tags: ['Мужчина', 'Женщина', 'Стритвир', 'Аксессуары'],
    packId: STARTER_PACK.id,
    ...glovesM,
    defaultColor: '#343842',
    genderVariants: { male: glovesM, female: glovesF },
    references: [
      {
        id: 'ref_gloves_01',
        title: 'Перчатки без пальцев',
        caption: 'Швы на запястье и плотный материал',
        material: 'Кожа + неопрен',
        imageSrc: REF_CORDURA,
        itemId: 'fingerless_gloves',
      },
    ],
  },
  // Gender-focused starter pieces
  {
    id: 'female_corset_bodice',
    name: 'Корсет-жилет',
    slot: 'torso',
    tags: ['Женщина', 'Фэнтези'],
    packId: STARTER_PACK.id,
    ...femaleCorsetVariant,
    defaultColor: '#6C3D4E',
    genderVariants: { female: femaleCorsetVariant },
    references: [
      {
        id: 'ref_corset_01',
        title: 'Корсет-жилет',
        caption: 'Шнуровка, косточки и плотная посадка по талии',
        material: 'Кожа + плотный хлопок',
        imageSrc: REF_COTTON,
        itemId: 'female_corset_bodice',
      },
    ],
  },
  {
    id: 'female_pleated_skirt',
    name: 'Плиссированная юбка',
    slot: 'legs',
    tags: ['Женщина', 'Стритвир'],
    packId: STARTER_PACK.id,
    ...femalePleatedSkirtVariant,
    defaultColor: '#3D4456',
    genderVariants: { female: femalePleatedSkirtVariant },
    references: [
      {
        id: 'ref_skirt_01',
        title: 'Плиссированная юбка',
        caption: 'Глубокие складки и посадка на талии',
        material: 'Костюмная шерсть',
        imageSrc: REF_DENIM,
        itemId: 'female_pleated_skirt',
      },
    ],
  },
  {
    id: 'male_heavy_cuirass',
    name: 'Тяжёлый нагрудник',
    slot: 'torso',
    tags: ['Мужчина', 'Броня', 'Фэнтези'],
    packId: STARTER_PACK.id,
    ...maleCuirassVariant,
    defaultColor: '#646D7E',
    genderVariants: { male: maleCuirassVariant },
    references: [
      {
        id: 'ref_cuirass_01',
        title: 'Тяжёлый нагрудник',
        caption: 'Ребро жёсткости и сегментная броня',
        material: 'Воронёная сталь',
        imageSrc: REF_CORDURA,
        itemId: 'male_heavy_cuirass',
      },
    ],
  },
];

/**
 * Creates the initial studio outfit adapted cleanly to the requested mannequin gender.
 */
export function createInitialLayers(gender: MannequinGender = 'male'): {
  layers: StudioLayer[];
  selectedLayerId: string;
} {
  const byId = (id: string) => STARTER_WARDROBE.find((w) => w.id === id)!;

  const makeInitial = (item: WardrobeItem, id: string): StudioLayer => {
    const v = item.genderVariants?.[gender] ?? item;
    return {
      id,
      itemId: item.id,
      name: item.name,
      slot: item.slot,
      x: v.defaultX,
      y: v.defaultY,
      width: v.width,
      height: v.height,
      scale: 100,
      rotation: 0,
      opacity: 100,
      flipX: false,
      flipY: false,
      color: item.defaultColor,
      visible: true,
      locked: false,
      appliedGender: gender,
      lineSrc: v.lineSrc,
      fillSrc: v.fillSrc,
    };
  };

  const layers: StudioLayer[] = [
    makeInitial(byId('techwear_backpack'), 'layer_init_backpack'),
    makeInitial(byId('beanie_hat'), 'layer_init_beanie'),
    makeInitial(byId('oversized_denim_jacket'), 'layer_init_denim'),
    makeInitial(byId('urban_hoodie'), 'layer_init_hoodie'),
    makeInitial(byId('cargo_pants'), 'layer_init_cargo'),
    makeInitial(byId('high_top_sneakers'), 'layer_init_sneakers'),
    getBaseMannequinLayer(gender),
  ];

  return {
    layers,
    selectedLayerId: 'layer_init_denim',
  };
}
