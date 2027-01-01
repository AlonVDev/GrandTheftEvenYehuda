// Real cars of Israel's streets, each made out of a detailed car that we have (src/render/remake.ts). One line per car: its name, the car it is made from,
// length, width, height, wheelbase, tyre and front overhang in millimetres, its headlamps, grille, tail lamps and rims (src/render/face.ts), power (hp),
// weight (kg) and how often it stands at the kerb. Sizes, power and weight are from memory, not looked up one by one, and may be a little off; tyre,
// overhang, lamps, grilles and how often are guesses. No maker's badge is drawn.
import type { Style } from '../render/face.ts';
import type { Sizes } from '../render/remake.ts';

const LINES = `
picanto c3 3595 1595 1485 2400 578 670 almond slotbig vert five 84 950 14
i10 micra 3670 1680 1480 2425 590 690 block hexlow vert multi 84 970 12
i20 leon 4040 1750 1450 2580 620 800 hawk hex boom twin 100 1100 14
i30 leon 4340 1795 1455 2650 632 880 hawk hex wrap ten 120 1280 8
ioniq5 etron 4635 1890 1605 3000 735 845 pixel none pixel turbine 217 1950 8
kona etron 4350 1825 1580 2660 665 840 split hex split five 141 1400 9
tucson etron 4500 1865 1650 2680 720 875 wing hexbig claw ten 180 1600 14
santafe patrol 4785 1900 1685 2765 740 950 split hexbig bar twin 200 1850 6
elantra charger 4675 1825 1430 2720 635 890 hawk hex bar twin 123 1280 8
rio c3 4065 1725 1450 2580 610 830 almond slot wrap five 100 1080 7
stonic micra 4140 1760 1520 2580 640 830 almond slot wrap multi 100 1150 10
niro etron 4420 1825 1570 2720 660 870 wing slot vert turbine 141 1450 13
sportage etron 4515 1865 1645 2680 720 890 boomer slotbig bar ten 180 1600 15
sorento patrol 4810 1900 1695 2815 745 940 block slotbig vert twin 230 1850 6
ev6 etron 4695 1890 1550 2900 735 845 wing none arc turbine 229 2000 4
carnival gt 5155 1995 1775 3090 710 965 block slotbig bar multi 200 2100 4
ceed leon 4310 1800 1447 2650 632 880 almond slot wrap twin 120 1290 4
seltos patrol 4370 1800 1630 2630 670 840 block slotbig bar five 177 1400 5
yaris c3 3940 1745 1500 2560 610 780 hawk trap wrap five 116 1090 12
corolla mkz 4630 1780 1435 2700 634 940 slim trap slim ten 122 1370 18
corollahb leon 4370 1790 1435 2640 634 910 slim trap boom twin 122 1360 7
camry charger 4885 1840 1445 2825 680 975 slim trap claw ten 218 1590 4
chr etron 4390 1795 1555 2640 690 905 boomer trap boom five 122 1420 10
yariscross etron 4180 1765 1595 2560 690 800 almond trap bar five 116 1200 9
rav4 patrol 4600 1855 1685 2690 705 925 slim hexbig wrap five 218 1650 7
hilux dcab 5325 1855 1815 3085 780 1000 hawk trapbig vert six 150 2080 7
landcruiser patrol 4840 1885 1890 2790 775 950 hawk bars vert six 204 2250 4
aygo c3 3700 1740 1510 2430 610 710 tall slot vert multi 72 950 4
octavia mkz 4689 1829 1470 2686 645 870 almond ribs boom twin 150 1350 14
superb mkz 4869 1864 1469 2841 665 900 slim ribs boom ten 190 1550 5
fabia c3 4108 1780 1459 2564 620 830 almond ribs boom five 95 1100 7
kamiq etron 4241 1793 1553 2651 660 850 split ribs boom five 110 1250 7
karoq patrol 4382 1841 1603 2638 670 870 almond ribs boom twin 150 1400 7
kodiaq patrol 4697 1882 1655 2791 710 910 almond ribs boom ten 150 1650 7
polo leon 4053 1751 1446 2548 620 800 almond slot wrap five 95 1120 5
golf leon 4284 1789 1456 2636 632 850 slim slot wrap ten 150 1300 8
passat mkz 4775 1832 1483 2791 650 880 slim bars slim twin 150 1450 4
tiguan etron 4509 1839 1675 2681 700 900 block bars wrap five 150 1550 5
transporter sprinter 4904 1904 1990 3000 670 910 block bars vert steel 150 2000 6
caddy gt 4500 1855 1797 2755 650 880 block slot vert steel 102 1500 5
ibiza leon 4059 1780 1444 2564 615 820 hawk hex boom multi 95 1110 6
arona etron 4138 1780 1552 2566 650 820 hawk hex boom five 110 1200 6
ateca etron 4381 1841 1615 2638 680 870 hawk hex boom ten 150 1400 4
mazda2 c3 4065 1695 1495 2570 600 800 slim shieldwide round five 90 1040 8
mazda3 mkz 4660 1795 1440 2725 640 895 slim shieldwide round ten 122 1330 13
mazda3hb leon 4460 1795 1435 2725 640 895 slim shieldwide round ten 122 1330 6
mazda6 mkz 4870 1840 1450 2830 670 950 slim shieldwide round twin 165 1480 4
cx30 etron 4395 1795 1540 2655 680 890 slim shieldwide round five 122 1400 6
cx5 etron 4550 1840 1675 2700 720 900 slim shieldwide round ten 165 1580 9
swift micra 3845 1735 1495 2450 595 790 almond hex block five 83 910 6
ignis micra 3700 1690 1595 2435 610 720 block bars block steel 83 870 4
jimny jeep 3645 1645 1720 2250 690 560 own none none five 102 1135 5
vitara patrol 4175 1775 1610 2500 660 820 block bars vert five 129 1200 4
scross etron 4300 1785 1585 2600 660 850 block hex wrap ten 129 1300 4
spacestar micra 3845 1665 1505 2450 570 760 almond bars vert steel 71 865 6
outlander patrol 4695 1810 1710 2670 710 960 slim shieldmask tall five 150 1550 6
asx etron 4365 1810 1640 2670 670 860 slim shieldmask wrap five 150 1330 5
eclipsex etron 4405 1805 1685 2670 690 935 slim shieldmask bar twin 163 1500 3
triton dcab 5305 1815 1795 3000 760 900 slim shieldmask vert six 150 1950 5
civic charger 4549 1802 1415 2735 640 860 slim slot claw ten 182 1350 4
jazz a2 4044 1694 1526 2517 600 830 almond slot vert five 109 1200 4
hrv etron 4340 1790 1582 2610 680 870 slim bars bar five 131 1380 3
crv patrol 4600 1855 1680 2662 700 920 block bars tall ten 184 1600 3
qashqai etron 4425 1835 1625 2665 700 880 boomer vee boom five 158 1450 9
juke etron 4210 1800 1595 2636 670 830 roundlow vee boom multi 114 1200 5
sentra charger 4640 1815 1450 2710 640 900 boomer vee boom five 149 1380 4
xtrail patrol 4680 1840 1725 2705 720 930 split vee boom ten 158 1600 5
navara dcab 5330 1850 1805 3150 770 920 block vee vert six 190 2000 4
leaf c3 4490 1788 1540 2700 632 950 boomer vee boom five 150 1580 2
clio leon 4050 1798 1440 2583 620 830 cshape hex cwrap twin 91 1100 6
captur etron 4227 1797 1576 2639 665 840 cshape hex cwrap five 91 1200 5
megane leon 4359 1814 1447 2669 640 920 cshape hex bar twin 140 1310 3
kangoo gt 4486 1919 1838 2716 650 890 cshape slot vert steel 95 1500 6
master sprinter 5075 2070 2307 3182 690 842 tall slot vert steel 135 2000 3
duster patrol 4341 1804 1693 2673 680 830 block bars block five 130 1300 7
sandero c3 4088 1848 1499 2604 625 820 block bars block steel 91 1080 3
p208 leon 4055 1745 1430 2540 615 820 fang framebig claw twin 100 1090 8
p2008 etron 4300 1770 1550 2605 670 860 fang framebig claw ten 130 1200 9
p308 leon 4367 1852 1441 2675 645 870 fang framebig claw ten 130 1300 4
p3008 etron 4447 1841 1624 2675 690 920 fang framebig claw ten 130 1400 6
p5008 patrol 4641 1844 1646 2840 700 920 fang framebig claw twin 130 1480 4
partner gt 4403 1848 1796 2785 650 890 almond framebig vert steel 100 1400 6
c3aircross gt 4154 1756 1637 2604 650 850 split slot block five 110 1250 4
c4 etron 4360 1800 1525 2670 690 880 split slot vee ten 130 1300 3
berlingo gt 4403 1848 1844 2785 650 890 split slot vert steel 100 1400 7
jumpy sprinter 4959 1920 1890 3275 680 880 almond slot vert steel 120 1700 4
fiat500 micra 3571 1627 1488 2300 575 700 round smile block five 69 900 6
panda a2 3653 1643 1551 2300 580 720 block smile tall steel 69 940 3
focus leon 4378 1825 1471 2700 640 880 almond trap wrap ten 125 1300 4
fiesta c3 4040 1735 1476 2493 610 810 almond trap tall five 95 1110 3
puma etron 4186 1805 1536 2588 660 840 tall trap wrap five 125 1200 3
kuga etron 4614 1883 1666 2710 710 920 almond trap wrap ten 150 1560 3
transit sprinter 5531 2059 2550 3300 710 1020 tall trap vert steel 130 2100 5
f150 dcab 5890 2030 1960 3690 840 950 cshape bars vert six 400 2200 2
spark micra 3635 1595 1475 2385 575 690 tall trap block steel 75 940 6
malibu mkz 4925 1855 1465 2830 680 930 slim trap wrap ten 160 1420 3
trax etron 4255 1775 1650 2555 660 850 block trap wrap five 140 1370 3
atto3 etron 4455 1875 1615 2720 690 860 slim none bar turbine 204 1680 12
dolphin micra 4290 1770 1570 2700 640 790 slim none bar five 204 1560 5
seal tesla 4800 1875 1460 2920 690 880 cshape none bar turbine 313 2050 4
geometryc etron 4432 1833 1560 2700 660 870 slim none bar turbine 204 1540 7
mg4 leon 4287 1836 1516 2705 680 800 hawk none bar twin 204 1600 6
mgzs etron 4323 1809 1649 2585 660 880 almond hexbig wrap five 143 1550 7
mg5 etron 4600 1818 1543 2659 640 930 slim none wrap five 156 1560 3
tiggo7 patrol 4500 1842 1746 2670 700 900 split hexbig bar ten 147 1480 5
tiggo8 patrol 4722 1860 1705 2710 710 930 almond hexbig bar twin 186 1600 6
jaecoo7 patrol 4500 1865 1680 2672 710 890 split bars bar ten 147 1550 6
omoda5 etron 4400 1830 1588 2630 690 890 split hexbig bar twin 147 1450 4
modely tesla 4751 1921 1624 2890 710 895 almond none cwrap turbine 384 2000 12
models tesla 4970 1964 1445 2960 700 930 almond none cwrap ten 670 2200 2
modelx etron 5036 1999 1684 2965 750 950 almond none slim turbine 670 2400 1
bmw1 leon 4319 1799 1434 2670 640 850 twin kidney boom ten 140 1390 3
bmw3 charger 4709 1827 1435 2851 670 795 twin kidney boom twin 184 1545 5
bmw5 charger 4963 1868 1479 2975 700 850 twin kidney boom ten 252 1700 3
bmwx1 etron 4447 1821 1598 2670 690 860 twin kidney boom five 140 1500 4
bmwx3 patrol 4708 1891 1676 2864 740 850 twin kidney boom twin 184 1800 3
bmwx5 patrol 4922 2004 1745 2975 780 870 twin kidney boom ten 340 2100 3
aclass leon 4419 1796 1440 2729 650 865 hawk star slim twin 136 1370 5
cclass mkz 4751 1820 1438 2865 680 830 hawk star slim ten 204 1650 5
eclass mkz 4923 1852 1468 2939 690 850 twin star slim ten 197 1700 4
sclass mkz 5179 1954 1503 3106 730 890 hawk star slim multi 367 2000 2
gla etron 4410 1834 1611 2729 690 860 hawk star slim five 163 1490 3
glc etron 4658 1890 1656 2873 730 860 hawk star slim ten 197 1800 3
gclass pat0 4825 1931 1969 2890 790 780 own none none five 422 2450 2
vito sprinter 5140 1928 1910 3200 670 895 tall star vert steel 136 2050 4
audia1 a2 4029 1740 1409 2563 625 800 hawk frame wrap ten 116 1180 3
audia3 mkz 4495 1816 1425 2636 640 880 hawk frame wrap ten 150 1375 4
audia4 mkz 4762 1847 1431 2820 660 870 slim frame wrap twin 190 1500 3
audiq3 etron 4484 1849 1616 2680 700 890 hawk frame wrap ten 150 1500 4
audiq5 etron 4663 1893 1659 2819 730 880 slim frame wrap twin 204 1750 3
xc40 patrol 4425 1863 1652 2702 710 850 hammer bars tallL five 190 1650 5
xc60 etron 4688 1902 1658 2865 740 870 hammer bars tallL ten 250 1800 3
xc90 patrol 4950 1923 1776 2984 760 870 hammer bars tallL ten 250 2050 2
defender patrol 4758 1996 1967 3022 815 850 round slots block five 300 2200 2
evoque etron 4371 1904 1649 2681 740 850 slim slot slim ten 200 1800 2
wrangler jeep 4334 1894 1838 2459 810 700 own none none five 272 1900 3
renegade pat0 4236 1805 1667 2570 680 830 own none none five 120 1400 3
compass etron 4394 1819 1629 2636 700 870 slim slots wrap five 130 1430 3
impreza mkz 4640 1775 1455 2670 640 910 cshape hex cwrap five 114 1350 4
xv leon 4465 1800 1615 2665 680 900 cshape hex cwrap five 156 1450 5
forester patrol 4640 1815 1730 2670 710 940 cshape hex cwrap ten 150 1550 4
lexusnx etron 4660 1865 1640 2690 730 930 hawk spindle bar ten 244 1750 2
porsche911 boxer 4519 1852 1298 2450 690 1005 own none none twin 385 1505 1
cayenne etron 4918 1983 1696 2895 770 920 tall slotbig bar ten 340 1985 2`;

/** The file a car is bent from, its sizes in metres, its faces and wheels, power and weight, and how many of it stand in the streets beside the others. */
export interface Recipe { base: string; sizes: Sizes; style: Style; hp: number; mass: number; often: number }
export type BookKind = `r_${string}`;
export const BOOK = new Map<BookKind, Recipe>(LINES.trim().split('\n').map((l) => {
  const [name, base, long, wide, high, axles, tyre, nose, lamp, grille, tail, wheel, hp, mass, often] = l.split(' '), m = (v: string) => Number(v) / 1000;
  return [`r_${name}`, { base, sizes: { long: m(long), wide: m(wide), high: m(high), axles: m(axles), tyre: m(tyre) / 2, nose: m(nose) }, style: { lamp, grille, tail, wheel }, hp: Number(hp), mass: Number(mass), often: Number(often) }];
}));
