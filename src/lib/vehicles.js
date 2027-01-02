// Carro e caminhão ficam na mesma lista; os comprados antes de existir carro não trazem o tipo.
export function activeVehicle(vehicles, kind = 'TRUCK') {
  return (Array.isArray(vehicles) ? vehicles : [])
    .find((vehicle) => vehicle.status === 'ACTIVE' && (vehicle.vehicleKind || 'TRUCK') === kind) || null
}
