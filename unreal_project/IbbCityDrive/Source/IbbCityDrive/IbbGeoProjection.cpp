#include "IbbGeoProjection.h"

FVector UIbbGeoProjection::LatLonToUnrealCm(double Latitude, double Longitude, double ElevationMeters)
{
    // UE coordinate convention: X = East (cm), Y = South (cm), Z = Up (cm)
    const double EastMeters = (Longitude - OriginLon) * MetersPerDegLon;
    const double NorthMeters = (Latitude - OriginLat) * MetersPerDegLat;
    const double UpMeters = ElevationMeters - OriginElevationM;
    return FVector(EastMeters * 100.0, -NorthMeters * 100.0, UpMeters * 100.0);
}

FVector2D UIbbGeoProjection::UnrealCmToLatLon(const FVector& WorldLocationCm)
{
    const double EastMeters = WorldLocationCm.X / 100.0;
    const double NorthMeters = -WorldLocationCm.Y / 100.0;
    const double Lon = OriginLon + (EastMeters / MetersPerDegLon);
    const double Lat = OriginLat + (NorthMeters / MetersPerDegLat);
    return FVector2D(Lat, Lon);
}
