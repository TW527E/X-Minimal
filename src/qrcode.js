  // A small QR code encoder for post links: byte mode, error correction level M/Q/H, versions 1 to 6
  // (up to 106/74/58 bytes). Returns the module grid as rows of booleans, true for dark, without the quiet zone.
  function qrMatrix(text,level='M'){
    const data=[...new TextEncoder().encode(text)];
    // Per version 1..6 for levels M (15%), Q (25%), H (30%): error correction codewords per block, block counts, and 2-bit format indicator.
    const LEVELS={
      M:{ecc:[10,16,26,18,24,16],blocks:[1,1,1,2,2,4],fmt:0},
      Q:{ecc:[13,22,18,26,18,24],blocks:[1,1,2,2,4,4],fmt:3},
      H:{ecc:[17,28,22,16,22,28],blocks:[1,1,2,4,4,4],fmt:2},
    };
    const spec=LEVELS[level]||LEVELS.M;
    const ECC=spec.ecc,BLOCKS=spec.blocks;
    const rawModules=v=>{let n=(16*v+128)*v+64;if(v>=2){const a=Math.floor(v/7)+2;n-=(25*a-10)*a-55;}return n;};
    let version=0;
    for(let v=1;v<=6;v++){
      const capacity=Math.floor(rawModules(v)/8)-ECC[v-1]*BLOCKS[v-1];
      if(4+8+data.length*8<=capacity*8){version=v;break;}
    }
    if(!version)return null;
    const size=version*4+17,ecc=ECC[version-1],blocks=BLOCKS[version-1];
    const total=Math.floor(rawModules(version)/8),capacity=total-ecc*blocks;
    // Bit stream: mode 0100, 8-bit length, bytes, terminator, then pad bytes.
    const bits=[];
    const push=(value,length)=>{for(let i=length-1;i>=0;i--)bits.push((value>>>i)&1);};
    push(4,4);push(data.length,8);for(const byte of data)push(byte,8);
    push(0,Math.min(4,capacity*8-bits.length));
    while(bits.length%8)bits.push(0);
    const codewords=[];
    for(let i=0;i<bits.length;i+=8)codewords.push(bits.slice(i,i+8).reduce((n,bit)=>n<<1|bit,0));
    for(let pad=0xEC;codewords.length<capacity;pad^=0xEC^0x11)codewords.push(pad);
    // Reed-Solomon over GF(256) with the polynomial 0x11D.
    const multiply=(x,y)=>{let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11D);z^=((y>>>i)&1)*x;}return z;};
    const divisor=new Array(ecc).fill(0);divisor[ecc-1]=1;
    for(let i=0,root=1;i<ecc;i++){
      for(let j=0;j<ecc;j++){divisor[j]=multiply(divisor[j],root);if(j+1<ecc)divisor[j]^=divisor[j+1];}
      root=multiply(root,2);
    }
    const remainder=block=>{
      const out=new Array(ecc).fill(0);
      for(const byte of block){const factor=byte^out.shift();out.push(0);divisor.forEach((coef,i)=>{out[i]^=multiply(coef,factor);});}
      return out;
    };
    const shortBlocks=blocks-total%blocks,shortLength=Math.floor(total/blocks);
    const parts=[];
    for(let i=0,k=0;i<blocks;i++){
      const length=shortLength-ecc+(i<shortBlocks?0:1),block=codewords.slice(k,k+length);k+=length;
      parts.push({data:block,ecc:remainder(block)});
    }
    const stream=[];
    for(let i=0;i<=shortLength-ecc;i++)for(const part of parts)if(i<part.data.length)stream.push(part.data[i]);
    for(let i=0;i<ecc;i++)for(const part of parts)stream.push(part.ecc[i]);
    // Function patterns.
    const grid=Array.from({length:size},()=>new Array(size).fill(false));
    const fixed=Array.from({length:size},()=>new Array(size).fill(false));
    const set=(x,y,dark)=>{grid[y][x]=dark;fixed[y][x]=true;};
    for(let i=0;i<size;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
    const finder=(cx,cy)=>{
      for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
        const x=cx+dx,y=cy+dy,d=Math.max(Math.abs(dx),Math.abs(dy));
        if(x>=0&&x<size&&y>=0&&y<size)set(x,y,d!==2&&d!==4);
      }
    };
    finder(3,3);finder(size-4,3);finder(3,size-4);
    if(version>=2){
      const far=size-7;
      for(const [cx,cy] of [[6,far],[far,6],[far,far]]){
        if(cx===6&&cy===6||cx===6&&cy===far||cx===far&&cy===6)continue;
        for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(cx+dx,cy+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
      }
    }
    const format=mask=>{
      const value=(spec.fmt<<3)|mask;// format bits: M=00, Q=11, H=10
      let rem=value;for(let i=0;i<10;i++)rem=(rem<<1)^((rem>>>9)*0x537);
      const word=((value<<10)|rem)^0x5412,bit=i=>((word>>>i)&1)===1;
      for(let i=0;i<=5;i++)set(8,i,bit(i));
      set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));
      for(let i=9;i<15;i++)set(14-i,8,bit(i));
      for(let i=0;i<8;i++)set(size-1-i,8,bit(i));
      for(let i=8;i<15;i++)set(8,size-15+i,bit(i));
      set(8,size-8,true);
    };
    format(0);
    // Codewords in the zigzag order, right to left in column pairs.
    for(let right=size-1,i=0;right>=1;right-=2){
      if(right===6)right=5;
      for(let vert=0;vert<size;vert++)for(let j=0;j<2;j++){
        const x=right-j,y=((right+1)&2)===0?size-1-vert:vert;
        if(!fixed[y][x]&&i<stream.length*8){grid[y][x]=((stream[i>>>3]>>>(7-(i&7)))&1)===1;i++;}
      }
    }
    const MASKS=[(x,y)=>(x+y)%2===0,(x,y)=>y%2===0,x=>x%3===0,(x,y)=>(x+y)%3===0,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2===0,(x,y)=>x*y%2+x*y%3===0,(x,y)=>(x*y%2+x*y%3)%2===0,(x,y)=>((x+y)%2+x*y%3)%2===0];
    const apply=mask=>{for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(!fixed[y][x]&&MASKS[mask](x,y))grid[y][x]=!grid[y][x];};
    // Penalty rules 1, 2 and 4 of the standard; enough to avoid masks that read badly.
    const penalty=()=>{
      let score=0,dark=0;
      for(let a=0;a<size;a++)for(const line of [i=>grid[a][i],i=>grid[i][a]]){
        let run=1;
        for(let i=1;i<=size;i++){if(i<size&&line(i)===line(i-1))run++;else{if(run>=5)score+=run-2;run=1;}}
      }
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        if(grid[y][x])dark++;
        if(x<size-1&&y<size-1){const c=grid[y][x];if(c===grid[y][x+1]&&c===grid[y+1][x]&&c===grid[y+1][x+1])score+=3;}
      }
      return score+Math.floor(Math.abs(dark*20-size*size*10)/(size*size))*10;
    };
    let best=0,lowest=Infinity;
    for(let mask=0;mask<8;mask++){
      apply(mask);format(mask);
      const score=penalty();if(score<lowest){lowest=score;best=mask;}
      apply(mask);
    }
    apply(best);format(best);
    return grid;
  }
