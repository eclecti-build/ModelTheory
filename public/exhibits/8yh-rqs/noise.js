// Simplex noise implementation for smooth procedural fields
(function(global) {
  'use strict';

  var F2 = 0.5 * (Math.sqrt(3) - 1);
  var G2 = (3 - Math.sqrt(3)) / 6;
  var F3 = 1 / 3;
  var G3 = 1 / 6;

  var grad3 = [
    [1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
    [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
    [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]
  ];

  function SimplexNoise(seed) {
    this.perm = new Uint8Array(512);
    this.permMod12 = new Uint8Array(512);
    var p = new Uint8Array(256);
    var rng = mulberry32(seed || 0);
    for (var i = 0; i < 256; i++) p[i] = i;
    for (var i = 255; i > 0; i--) {
      var j = (rng() * (i + 1)) | 0;
      var tmp = p[i]; p[i] = p[j]; p[j] = tmp;
    }
    for (var i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255];
      this.permMod12[i] = this.perm[i] % 12;
    }
  }

  function mulberry32(a) {
    return function() {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function dot2(g, x, y) { return g[0]*x + g[1]*y; }
  function dot3(g, x, y, z) { return g[0]*x + g[1]*y + g[2]*z; }

  SimplexNoise.prototype.noise2D = function(xin, yin) {
    var n0, n1, n2;
    var s = (xin + yin) * F2;
    var i = Math.floor(xin + s);
    var j = Math.floor(yin + s);
    var t = (i + j) * G2;
    var X0 = i - t;
    var Y0 = j - t;
    var x0 = xin - X0;
    var y0 = yin - Y0;
    var i1, j1;
    if (x0 > y0) { i1 = 1; j1 = 0; }
    else { i1 = 0; j1 = 1; }
    var x1 = x0 - i1 + G2;
    var y1 = y0 - j1 + G2;
    var x2 = x0 - 1.0 + 2.0 * G2;
    var y2 = y0 - 1.0 + 2.0 * G2;
    var ii = i & 255;
    var jj = j & 255;
    var gi0 = this.permMod12[ii + this.perm[jj]];
    var gi1 = this.permMod12[ii + i1 + this.perm[jj + j1]];
    var gi2 = this.permMod12[ii + 1 + this.perm[jj + 1]];
    var t0 = 0.5 - x0*x0 - y0*y0;
    if (t0 < 0) n0 = 0.0;
    else { t0 *= t0; n0 = t0 * t0 * dot2(grad3[gi0], x0, y0); }
    var t1 = 0.5 - x1*x1 - y1*y1;
    if (t1 < 0) n1 = 0.0;
    else { t1 *= t1; n1 = t1 * t1 * dot2(grad3[gi1], x1, y1); }
    var t2 = 0.5 - x2*x2 - y2*y2;
    if (t2 < 0) n2 = 0.0;
    else { t2 *= t2; n2 = t2 * t2 * dot2(grad3[gi2], x2, y2); }
    return 70.0 * (n0 + n1 + n2);
  };

  SimplexNoise.prototype.noise3D = function(xin, yin, zin) {
    var n0, n1, n2, n3;
    var s = (xin + yin + zin) * F3;
    var i = Math.floor(xin + s);
    var j = Math.floor(yin + s);
    var k = Math.floor(zin + s);
    var t = (i + j + k) * G3;
    var X0 = i - t, Y0 = j - t, Z0 = k - t;
    var x0 = xin - X0, y0 = yin - Y0, z0 = zin - Z0;
    var i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) { i1=1;j1=0;k1=0;i2=1;j2=1;k2=0; }
      else if (x0 >= z0) { i1=1;j1=0;k1=0;i2=1;j2=0;k2=1; }
      else { i1=0;j1=0;k1=1;i2=1;j2=0;k2=1; }
    } else {
      if (y0 < z0) { i1=0;j1=0;k1=1;i2=0;j2=1;k2=1; }
      else if (x0 < z0) { i1=0;j1=1;k1=0;i2=0;j2=1;k2=1; }
      else { i1=0;j1=1;k1=0;i2=1;j2=1;k2=0; }
    }
    var x1=x0-i1+G3, y1=y0-j1+G3, z1=z0-k1+G3;
    var x2=x0-i2+2*G3, y2=y0-j2+2*G3, z2=z0-k2+2*G3;
    var x3=x0-1+3*G3, y3=y0-1+3*G3, z3=z0-1+3*G3;
    var ii=i&255, jj=j&255, kk=k&255;
    var gi0=this.permMod12[ii+this.perm[jj+this.perm[kk]]];
    var gi1=this.permMod12[ii+i1+this.perm[jj+j1+this.perm[kk+k1]]];
    var gi2=this.permMod12[ii+i2+this.perm[jj+j2+this.perm[kk+k2]]];
    var gi3=this.permMod12[ii+1+this.perm[jj+1+this.perm[kk+1]]];
    var t0=0.6-x0*x0-y0*y0-z0*z0;
    if(t0<0)n0=0;else{t0*=t0;n0=t0*t0*dot3(grad3[gi0],x0,y0,z0);}
    var t1=0.6-x1*x1-y1*y1-z1*z1;
    if(t1<0)n1=0;else{t1*=t1;n1=t1*t1*dot3(grad3[gi1],x1,y1,z1);}
    var t2=0.6-x2*x2-y2*y2-z2*z2;
    if(t2<0)n2=0;else{t2*=t2;n2=t2*t2*dot3(grad3[gi2],x2,y2,z2);}
    var t3=0.6-x3*x3-y3*y3-z3*z3;
    if(t3<0)n3=0;else{t3*=t3;n3=t3*t3*dot3(grad3[gi3],x3,y3,z3);}
    return 32*(n0+n1+n2+n3);
  };

  global.SimplexNoise = SimplexNoise;
})(window);
