/* solarlunar 的 package.json exports 未带 types，这里补充最小声明 */
declare module 'solarlunar' {
  export interface SolarLunarResult {
    lYear: number
    lMonth: number
    lDay: number
    monthCn: string
    dayCn: string
    isLeap: boolean
    term: string
    isTerm: boolean
  }
  const solarLunar: {
    solar2lunar(year?: number, month?: number, day?: number): SolarLunarResult | -1
  }
  export default solarLunar
}
