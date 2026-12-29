// Thai in Latin letters at reading size. The bar of ʉ reaches past its sides, so in "kʉʉn" the two bars meet and look like a
// line drawn through the word: each ʉ is given a little room of its own.

export function Roman({ children }: { children: string }) {
  return <span className="t-roman">{children.split(/(ʉ[\u0300-\u036f]*)/).map((x, i) => (i % 2 ? <span key={i} className="bar-u">{x}</span> : x))}</span>;
}
