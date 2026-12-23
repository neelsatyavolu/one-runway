[out:json][timeout:60];
(way["amenity"="parking"]["parking"!~"multi-storey|underground|rooftop"](32.708,-117.235,32.752,-117.140);
 way["leisure"~"pitch|park|garden"](32.708,-117.235,32.752,-117.140);
 way["landuse"="grass"](32.708,-117.235,32.752,-117.140););
out tags geom;
