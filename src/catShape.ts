// Half of the bevel silhouette in the mascot artwork's coordinates.
const half='M724 323 Q640 323 547 360 Q536 364 530 352 L414 147 Q394 123 393 156 L402 434 Q402 451 384 443 L249 401 Q216 393 235 420 L329 535 Q341 551 320 554 L190 573 Q152 580 187 602 L321 663 Q334 670 323 682 L227 781 Q204 810 245 801 L392 761 Q403 757 416 767 Q555 895 724 895 Z'
export const catShape=`<path d="${half}"/><path transform="translate(1448 0) scale(-1 1)" d="${half}"/>`
export const catStamp=`<g transform="translate(113 137) scale(.12)" fill="#111219">${catShape}<path fill="none" stroke="white" stroke-width="54" stroke-linecap="round" d="M496 559L620 652 M952 559L828 652"/><path fill="none" stroke="white" stroke-width="27" stroke-linecap="round" d="M685 745 Q724 647 763 745"/></g>`
